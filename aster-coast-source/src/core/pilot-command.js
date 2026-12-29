// UI coordinates describe pilot intention: right means bank/steer right.
// The solver's local +Z roll convention is right-wing-UP, so its signed
// physical roll demand is opposite. Keep raw solver API and physics tests stable.
export function pilotCommand(command){
 return {...command,roll:-(Number(command.roll)||0)};
}
