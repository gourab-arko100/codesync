/** Track persistence independently of the transport's receipt of a Yjs update. */
export class DocumentSaveState {
  private generation=0;
  private pending=false;
  private probe?:{generation:number;revision:string};

  changed(local:boolean) {
    this.generation++;
    this.pending ||= local;
    this.probe=undefined;
  }

  get dirty(){return this.pending;}
  get version(){return this.generation;}

  request(generation:number,revision:string) {
    if(!this.pending||generation!==this.generation)return false;
    this.probe={generation,revision};
    return true;
  }

  acknowledge(revision:string){
    if(!this.probe||this.probe.generation!==this.generation||this.probe.revision!==revision)return false;
    this.pending=false;
    this.probe=undefined;
    return true;
  }
}
