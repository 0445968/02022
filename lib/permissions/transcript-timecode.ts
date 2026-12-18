/** Reader-facing transcript labels are editorial text. Only unambiguous
 * elapsed recording timecodes enable seeking; other labels stay plain text. */
export function transcriptSeconds(value:unknown):number|null{
 if(typeof value!=='string'||value.length>30)return null;
 const text=value.trim();
 const m=/^(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)(?:\.(\d{1,3}))?$/.exec(text);
 if(!m)return null;
 const hours=m[1]===undefined?0:Number(m[1]),minutes=Number(m[2]);
 if(m[1]!==undefined&&(m[2].length!==2||minutes>59))return null;
 const seconds=hours*3600+minutes*60+Number(m[3])+(m[4]?Number('0.'+m[4]):0);
 return Number.isFinite(seconds)&&seconds>=0&&seconds<360000?seconds:null;
}
/** Bound the input and reject timecodes beyond a known duration. */
export function validRecordingSeek(seconds:number,duration:number):boolean{
 return Number.isFinite(seconds)&&seconds>=0&&seconds<360000&&(!Number.isFinite(duration)||seconds<=duration);
}

/** Media with no finite duration must expose a seekable range containing the
 * requested point. Do not assume an unbounded stream is seekable. */
export function recordingSeekSupported(seconds:number,duration:number,ranges:readonly (readonly [number,number])[]):boolean{
 return validRecordingSeek(seconds,duration)&&(Number.isFinite(duration)||ranges.some(([start,end])=>Number.isFinite(start)&&Number.isFinite(end)&&seconds>=start&&seconds<=end));
}
