import { defaultParty, minimumSeats, validParty } from "./gameOptions.js";
import { isParty, type LocalMode } from "./local";
import type { PartyId, PartySettings } from "./partyTypes";
import type { Difficulty } from "./bot.js";

export type PartyLaunch = PartySettings & {game:PartyId; mode:LocalMode; resume:boolean};

export function partyAddress({game,mode,count,botSeats,seconds,rounds,level}:PartyLaunch) {
  return `?game=${game}&mode=${mode}&players=${count}&bots=${botSeats.length}&seconds=${seconds}&rounds=${rounds}&level=${level}`;
}
export function parseParty(params:URLSearchParams):PartyLaunch|null {
  const game = params.get("game");
  const mode = params.get("mode");
  if (!isParty(game) || mode !== "local" && mode !== "solo") return null;
  const base = defaultParty(game);
  const count = Number(params.get("players") ?? (Math.max(minimumSeats(game), mode==="solo" ? 1 : 2)));
  const bots = Number(params.get("bots") ?? (mode==="solo" ? count-1 : 0));
  if (!Number.isInteger(bots) || bots<0 || bots>3) return null;
  const value:PartyLaunch = {
    game,mode,count,starter:1,resume:true,
    botSeats:Array.from({length:bots},(_,i)=>count-bots+i+1),
    rounds:Number(params.get("rounds") ?? base.rounds), seconds:Number(params.get("seconds") ?? base.seconds),
    level:(params.get("level") ?? base.level) as Difficulty,
  };
  return validParty(game,value) ? value : null;
}
