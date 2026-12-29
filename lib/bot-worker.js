import { chooseMove } from "./bot.js";

self.onmessage = ({ data: { position, difficulty } }) => {
  self.postMessage(chooseMove(position, difficulty));
};
