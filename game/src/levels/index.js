// Every district the port has so far, by id. Gates and gondolas travel between these.
import { opening } from "./opening.js";
import { center } from "./center.js";
import { wetCrown } from "./wet-crown.js";
import { fallenPetal } from "./fallen-petal.js";
import { stranglerWard } from "./strangler-ward.js";
import { deadHead } from "./dead-head.js";
import { firstbloom } from "./firstbloom.js";
import { thornwood } from "./thornwood.js";

export const LEVELS = {
  opening, center,
  "wet-crown": wetCrown, "fallen-petal": fallenPetal, "strangler-ward": stranglerWard,
  "dead-head": deadHead, firstbloom, thornwood
};
