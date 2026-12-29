import { chooseChess } from "./chessBot.js";

self.onmessage = ({ data: { position, difficulty } }) => {
  self.postMessage(chooseChess(position, difficulty));
};
