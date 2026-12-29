import test from "node:test";
import assert from "node:assert/strict";
import { formatTime, pencil, prune, readBook } from "../lib/pencil.ts";

test("Pencil notes stay private on a shared board and clear only conflicting candidates", () => {
  const board = Array(81).fill(0);
  const { marks } = readBook(null, "one", board);
  let books = marks;
  for (const seat of [1,2]) {
    for (const i of [0,1,10,18,27,40,60]) {
      books = pencil(books, seat, i, 7);
      books = pencil(books, seat, i, seat);
    }
  }
  assert.ok(marks.flat().every(v=>v===0));
  assert.equal(books[0][10],130);
  assert.equal(books[1][10],132);
  const toggled = pencil(books, 1, 10, 7);
  assert.equal(toggled[0][10],2);
  assert.equal(toggled[1][10],132);
  const erased = pencil(toggled, 1, 10, 0);
  assert.equal(erased[0][10],0);
  assert.equal(erased[1][10],132);
  board[0]=7;
  const actual=prune(board,books);
  for (const [index, book] of actual.entries()) {
    assert.equal(book[0],0);
    for (const i of [1,10,18,27]) assert.equal(book[i],1<<(index+1));
    for (const i of [40,60]) assert.equal(book[i],books[index][i]);
  }
});

test("Saved notes, cursor and pause only apply to the matching puzzle", () => {
  const board=Array(81).fill(0);
  board[0]=5;
  const blank=readBook(null,"new",board);
  const data={id:"old",marks:pencil(blank.marks,1,2,3),selected:18,seconds:723,paused:true};
  const saved=JSON.stringify(data);
  const restored=readBook(saved,"old",board);
  assert.deepEqual(restored,{marks:data.marks,selected:18,seconds:723,paused:true});
  assert.deepEqual(readBook(saved,"new",board),blank);
  for (const bad of ["{", "null", "0", '{"id":"old","marks":[{},[]]}', '{"id":"old","marks":[[],[]]}']) {
    assert.deepEqual(readBook(bad,"old",board),blank);
  }
  data.marks=structuredClone(data.marks);
  data.marks[0][2]=1<<5;
  data.marks[1][1]=-8;
  data.marks[0][4]=65535;
  data.marks[1][7]="7";
  Object.assign(data,{selected:81,seconds:-5,paused:1});
  assert.deepEqual(readBook(JSON.stringify(data),"old",board),blank);
});

test("Sudoku clock shows minutes, seconds and full hours", () => {
  assert.deepEqual([0,1,60,3599,3600,3712].map(formatTime), ["00:00","00:01","01:00","59:59","1:00:00","1:01:52"]);
});
