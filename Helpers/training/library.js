// An exercise for everything the report can find. Short, with what everybody has: a racket, shuttles, half a court.
// Keys: the measures of the six skills (NetCordML/skills), and the notes of the report (Helpers/report/*Notes.js).
//   title   what it is called       how   what to do       much   how often       with   who is needed
const ex = (title, how, much, who = 'partner') => ({ title, how, much, with: who });

export const LIBRARY = {
  // --- reaction
  react_start: ex('Hop, then go', 'Your partner stands at the net and points to a corner. Hop when the arm moves, take two fast steps to that corner, and come back.', '6 rounds of 30 seconds, 30 seconds rest'),
  react_hop: ex('Hop on every hit', 'Your partner hits, you make the small hop at that very moment and say “hop” out loud. Then play normal rallies and keep saying it.', '4 rounds of 1 minute'),
  react_land: ex('Be down in time', 'Your partner claps. When you hear it, both feet must already be on the floor and the knees bent: so hop just before.', '3 times 20 claps'),
  // --- technique, over the head
  over_high: ex('Touch it high', 'Hang a shuttle on a string so high that you only reach it with a straight arm. Swing and touch it, first standing, then with a small jump.', '3 times 15 swings', 'alone'),
  over_front: ex('Catch it in front', 'Your partner lifts high to the back. Do not hit: catch the shuttle with your free hand in front of your head. When that works every time, hit it there.', '3 times 10 lifts'),
  over_arm: ex('Throw it far', 'Throw an old shuttle from the back line over the net, as far as you can. That is the same long arm as in a clear. Then 10 clears with the same feeling.', '3 times 10 throws', 'alone'),
  over_turn: ex('Side-on first', 'Swing without a shuttle: before every swing stand still for a second, side-on, racket shoulder at the back. Then 10 clears with the same turn.', '3 times 15 swings', 'alone'),
  over_other_arm: ex('Point at it', 'Your partner lifts. Point at the shuttle with your free hand until just before you hit. Your partner calls when the hand is down.', '4 times 10 lifts'),
  over_ready: ex('Racket up first', 'Your partner lifts. Say “up” when your racket hand is next to your ear. It has to come before your feet stop.', '4 times 10 lifts'),
  // --- technique, at the net and while waiting
  front_high: ex('Take it at the tape', 'Your partner throws the shuttle just over the net. Racket out in front first, then the last step: hit it as near to the tape as you can.', '4 times 10 on each side'),
  front_arm: ex('Racket first, then the foot', 'Walk to the front corners without a shuttle. The arm is stretched out before the foot of the last step lands.', '3 times 10 to each corner', 'alone'),
  front_trunk: ex('Chest up', 'Lunge to a front corner and stay there for two seconds: chest up, back straight, go low with the legs.', '3 times 10 to each corner', 'alone'),
  front_other_arm: ex('Wings', 'Lunge and stay for two seconds with the free arm stretched out behind you, as high as the shoulder. It pulls you back up.', '3 times 10 to each corner', 'alone'),
  wait_hand: ex('Racket up or lose the point', 'Play to 5. Whenever your racket hangs below the chest while the partner hits, the point is theirs.', '3 games to 5'),
  wait_front: ex('Racket up or lose the point', 'Play to 5. Whenever your racket is next to the body and not in front of it while the partner hits, the point is theirs.', '3 games to 5'),
  // --- footwork
  foot_lunge: ex('One long step', 'Put a shuttle on the floor one long lunge away from the front corner. From there you may only take one step to the net, and one back.', '4 times 8 to each side', 'alone'),
  foot_racket_leg: ex('Same hand, same foot', 'Go slowly to both front corners: the last step is always with the foot of the racket hand. Get faster only after ten right ones in a row.', '3 times 10 to each corner', 'alone'),
  foot_knee: ex('Heel first', 'Lunge slowly in front of a mirror or a camera: land on the heel, foot and knee point the same way, the knee stays above the foot.', '3 times 10 with each leg', 'alone'),
  foot_up: ex('In and out', 'Lunge, touch the shuttle, and be back at the service line before your partner has said “one, two”.', '5 times 6 to each corner'),
  foot_back: ex('Touch the middle', 'Footwork to the six corners. After every corner both feet have to touch the middle before your partner calls the next one.', '5 rounds of 40 seconds'),
  foot_still: ex('Freeze', 'Rally at half speed. Whenever your partner hits, you stand still, wherever you are. Then go.', '3 rounds of 2 minutes'),
  foot_wide: ex('Wide landing', 'Put two shuttles on the floor, a shoulder and a half apart. Hop on the spot and land outside of both, ready to go.', '4 rounds of 30 seconds', 'alone'),
  foot_low: ex('Sit a little', 'Rally with your knees bent so much that your free hand could touch your knee. Your partner calls when you stand up straight.', '4 rounds of 2 minutes'),
  // --- deception
  fool_read: ex('Wait for the shuttle', 'Your partner plays a net shot or a lift from the same swing. You may only start when the shuttle has left the racket.', '4 times 12'),
  fool_other: ex('Hold it', 'At the net: racket there early, wait half a second, and only then decide: net shot or lift. Your partner tells you when they could see it before.', '4 times 12'),
  // --- grip and endurance
  grip_backhand: ex('Thumb and fingers', 'Your partner feeds to your forehand and your backhand in turn. Hold the racket loose, turn it with the fingers, thumb flat for the backhand.', '4 times 20'),
  grip_forehand: ex('Thumb and fingers', 'Your partner feeds to your forehand and your backhand in turn. Hold the racket loose, turn it with the fingers, thumb flat for the backhand.', '4 times 20'),
  tired: ex('Fast to the end', 'Fast footwork to all six corners, then rest just as long. Add one round every week.', '8 rounds of 30 seconds, 30 seconds rest', 'alone'),
  // --- what costs points
  short_rallies: ex('The first four shots', '20 serves and 20 returns, then play points that stop after the fourth shot.', '15 minutes'),
  long_rallies: ex('Win the long ones', 'Play to 5; a point only counts after eight shots. Under pressure: high and deep.', '3 games to 5'),
  serve_loses: ex('Serve, then be ready', 'Low serves over a string a hand above the tape. Then play points to 5 on your own serve only.', '30 serves, 3 games to 5'),
  return_loses: ex('Attack the serve', 'Your partner serves. Step in early and place the return into one of the four corners, never back to the middle.', '30 serves'),
  ran_more: ex('Make them run', 'Games to 11 in which you may only aim at the four corners. Back to the middle after every shot.', '2 games to 11'),
  rear_court: ex('Get to the back corners', 'Your partner feeds to your two back corners in turn. Get behind the shuttle, and back to the middle after every shot.', '4 rounds of 2 minutes'),
  pushed_back: ex('Back, then straight to the middle', 'High shots to the back. After each one, step forward and touch the middle before the next.', '3 times 10'),
  side_bias: ex('Work on the open side', 'Shots only on the side you use less, then footwork to that side without a shuttle.', '3 times 10, then 2 minutes'),
  point_deficit: ex('Close out the game', 'Play games that start at 17-17. Count how often you win them.', '4 games'),
  avgSpeed: ex('Quick first step', 'Short sprints from the middle to a corner that your partner calls. Small hop just before you go.', '10 sprints'),
  topSpeed: ex('Strong lunges', 'Lunges to the front corners as fast as you can, with a full rest in between.', '4 times 6', 'alone'),
  // --- mistakes: the stroke and where it went
  mistakes_block_net: ex('Smash defence', 'Your partner smashes at half speed. Racket out in front, loose grip, and push the shuttle up over the tape.', '4 times 12'),
  mistakes_net_shot_net: ex('Over the string', 'Tie a string a hand above the tape. Net shots go between the tape and the string.', '4 times 15 on each side'),
  mistakes_smash_net: ex('Smash from in front', 'Your partner lifts. Only smash when the shuttle is in front of you, else play a clear. Aim at the service line.', '3 times 12'),
  mistakes_smash_long: ex('Smash down', 'Put a towel a metre behind the service line and hit it with your smashes.', '3 times 12'),
  mistakes_smash_wide: ex('Smash inside', 'Lay shuttles half a metre inside the side lines and aim your smashes at them.', '3 times 12'),
  mistakes_drop_net: ex('Drop with air', 'Drops over a string a hand above the tape, with the same swing as a clear.', '4 times 12'),
  mistakes_clear_long: ex('Half a metre inside', 'Lay two shuttles half a metre in front of the back line. Your clears have to land in front of them.', '4 times 12'),
  mistakes_clear_wide: ex('Inside the corner', 'Lay a towel into each back corner of the singles court. Clears onto the towel.', '4 times 12'),
  mistakes_lift_long: ex('Half a metre inside', 'Lay two shuttles half a metre in front of the back line. Your lifts have to land in front of them.', '4 times 12'),
  mistakes_lift_wide: ex('Inside the corner', 'Lay a towel into each back corner of the singles court. Lifts onto the towel.', '4 times 12'),
  mistakes_lift_net: ex('From under the shuttle', 'Your partner throws the shuttle over the net. Get low with the legs and swing up from under it.', '4 times 12'),
  mistakes_push_or_drive_net: ex('Flat and fast', 'Drives with your partner from the middle, racket in front of the chest, short swing.', '5 rounds of 1 minute'),
  mistakes_push_or_drive_long: ex('Flat and fast', 'Drives with your partner from the middle: the shuttle has to come down before the back line.', '5 rounds of 1 minute'),
  mistakes_serve_net: ex('Thirty low serves', 'Serve over a string a hand above the tape, before every training.', '30 serves', 'alone'),
  mistakes_serve_short: ex('Thirty low serves', 'Serve onto a towel right behind the service line, before every training.', '30 serves', 'alone'),
};

export const exerciseFor = (key) => LIBRARY[key] || null;
