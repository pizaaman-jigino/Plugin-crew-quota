'use strict';
// Only literal, complete user-selected command names. Never eval or run the remainder as a shell command.
function matches(value,name){
  if(!['crew','quota'].includes(name)||typeof value!=='string')return false;
  return ['$','@','/'].some(mark=>value===mark+name);
}
module.exports={matches};
