// How well the computer plays. It uses the same cue, engine and rules as the person at the table; what makes it weaker
// or stronger is what makes people so: how true they aim and hit, how far ahead they think, and which shots they know.
// How each level does in complete matches: docs/tasks/T-018 (tools/rival-league.mjs measures it).

/**
 * aim     rad, spread of the line the cue is laid on
 * stroke  rad, spread that the arm adds while it goes forward
 * tip     m, spread of the spot where the tip meets the ball, sideways and up and down
 * speed   share of the speed, spread
 * reads   0-1, how much of the throw between the balls is allowed for; the rest is aimed as if there were none
 * rails   rad, spread that every cushion before the hit adds: judging angles off a rail
 * plan    0-1, how much the choice looks at the table that is left, rather than only at the ball going in
 * whim    spread of the worth of a shot: how often the second best one is played
 * knows   what it can think of: 'safe' (leaving nothing), 'bank', 'combo', 'side' (side spin), 'push' (a push-out)
 * tries   how many shots are played through in the head to pick from, and then `again` times each, with the errors above
 * power   m/s of the break
 * run     how often it expects to make the next ball: decides what it dares
 * safety  worth of a table on which there is nothing to pot
 */
const DEG = Math.PI / 180;
export const LEVELS = {
  new: {
    label: 'Mới chơi', note: 'Nhắm bi dễ, hay trượt, chưa biết chạy bi',
    aim: 0.95 * DEG, stroke: 0.6 * DEG, tip: 0.0032, speed: 0.2, reads: 0.3, rails: 5 * DEG, plan: 0.1, whim: 0.1,
    knows: [], tries: 40, again: 4, power: 6.3, run: 0.4, safety: 0.3,
  },
  casual: {
    label: 'Phong trào', note: 'Ăn được bi vừa tầm, thỉnh thoảng thủ',
    aim: 0.29 * DEG, stroke: 0.19 * DEG, tip: 0.0014, speed: 0.13, reads: 0.65, rails: 2.8 * DEG, plan: 0.55, whim: 0.05,
    knows: ['safe', 'combo'], tries: 110, again: 6, power: 7.6, run: 0.6, safety: 0.38,
  },
  good: {
    label: 'Khá', note: 'Điều bi được, biết thủ, biết đánh băng',
    aim: 0.15 * DEG, stroke: 0.1 * DEG, tip: 0.0008, speed: 0.08, reads: 0.9, rails: 1.5 * DEG, plan: 0.9, whim: 0.02,
    knows: ['safe', 'combo', 'bank', 'side', 'push'], tries: 190, again: 9, power: 8.8, run: 0.78, safety: 0.46,
  },
  pro: {
    label: 'Cao thủ', note: 'Ít trượt, dọn bàn và thủ rất chắc',
    aim: 0.065 * DEG, stroke: 0.045 * DEG, tip: 0.0004, speed: 0.045, reads: 1, rails: 0.8 * DEG, plan: 1, whim: 0,
    knows: ['safe', 'combo', 'bank', 'side', 'push'], tries: 260, again: 12, power: 9.6, run: 0.9, safety: 0.52,
  },
};
export const DEFAULT_LEVEL = 'casual';
export const levelOf = (name) => LEVELS[name] ?? LEVELS[DEFAULT_LEVEL];
