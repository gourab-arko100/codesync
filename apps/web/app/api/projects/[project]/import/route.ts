import {importProjectArchive} from '../../../../../lib/archive-import';
export async function POST(request:Request,{params}:{params:Promise<{project:string}>}) {
  return importProjectArchive(request,(await params).project);
}
