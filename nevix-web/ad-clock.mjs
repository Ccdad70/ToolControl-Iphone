// NÉVIX: clock for approved ad-supported playback only.
// Call sample with a monotonic millisecond clock; finishBreak also handles no-fill.
export function createAdClock({intervalSeconds=1500,maxSampleSeconds=5}={}){
 if(!Number.isFinite(intervalSeconds)||intervalSeconds<1)throw new RangeError('invalid interval');
 if(!Number.isFinite(maxSampleSeconds)||maxSampleSeconds<=0)throw new RangeError('invalid sample limit');
 let elapsed=0,previous=null,pending=false;
 function sample({now,playing=false,eligible=false,premium=false,source='',seeking=false,buffering=false,advertising=false}={}){
  if(!Number.isFinite(now)){previous=null;return false;}
  const valid=playing&&eligible&&!premium&&!seeking&&!buffering&&!advertising;
  if(premium){elapsed=0;pending=false;previous=null;return false;}
  if(valid&&previous&&previous.source===source&&!pending){
   const seconds=(now-previous.now)/1000;
   if(seconds>0&&seconds<=maxSampleSeconds)elapsed+=seconds;
  }
  previous=valid?{source,now}:null;
  if(valid&&!pending&&elapsed>=intervalSeconds){pending=true;previous=null;return true;}
  return false;
 }
 function finishBreak(){if(!pending)return false;elapsed=0;pending=false;previous=null;return true;}
 function suspend(){previous=null;}
 function snapshot(){return {elapsedSeconds:elapsed,pending,intervalSeconds};}
 return {sample,finishBreak,suspend,snapshot};
}
