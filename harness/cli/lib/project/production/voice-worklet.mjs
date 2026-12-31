// Downsample a host-supplied mono stream to 20 ms PCM frames.
// The worklet never routes local speech back to the speakers.
class PartyVoice extends AudioWorkletProcessor {
  static get parameterDescriptors(){
    return [{name:'talk',defaultValue:0,minValue:0,maxValue:1,automationRate:'k-rate'}];
  }
  constructor(){
    super();
    this.reset();
  }
  reset(){
    this.samples=new ArrayBuffer(640);
    this.frame=new DataView(this.samples);
    this.offset=this.phase=this.sum=this.count=0;
  }
  process(inputs,outputs,{talk}){
    if(talk[0]<.5){
      if(this.offset||this.count)this.reset();
      return true;
    }
    const input=inputs[0]?.[0];
    if(!input)return true;
    for(const sample of input){
      this.sum+=sample;this.count++;
      this.phase+=16000;
      if(this.phase>=sampleRate){
        this.phase-=sampleRate;
        const value=Math.round(this.sum/this.count*32767);
        this.frame.setInt16(this.offset,Math.max(-32768,Math.min(32767,value)),true);
        this.sum=this.count=0;
        if((this.offset+=2)===640){
          this.port.postMessage(this.samples,[this.samples]);
          this.reset();
        }
      }
    }
    return true;
  }
}
registerProcessor('ga-party-voice',PartyVoice);
