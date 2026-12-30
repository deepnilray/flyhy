// Pilot eye and gaze belong to the same rigid local transform as the cockpit.
// World-space lag is appropriate for a trailing chase camera, never a seated eye.
export function rigidCockpitOffsets(localEye,localLook,aircraftQuaternion,eyeOffset,lookOffset){
 eyeOffset.copy(localEye).applyQuaternion(aircraftQuaternion);
 lookOffset.copy(localLook).applyQuaternion(aircraftQuaternion);
}
export function orientRigidCockpit(camera,aircraftQuaternion,target,pitch,roll){
 // Preserve the exact original settled unbanked view in ordinary attitudes.
 // At bank/high pitch the body's up axis avoids a horizon-based camera flip.
 camera.up.set(0,1,0);
 if(roll!==0||Math.abs(pitch)>Math.PI/4)camera.up.applyQuaternion(aircraftQuaternion);
 camera.lookAt(target);
}
