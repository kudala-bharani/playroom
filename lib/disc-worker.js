import { chooseDisc } from "./discBot.js";

self.onmessage = ({data:{position,difficulty}}) => {
  self.postMessage(chooseDisc(position,difficulty));
};
