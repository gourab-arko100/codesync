import {expect,test,type Page} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import ts from 'typescript';

async function harness(page:Page) {
  await page.route('**/__runtime/**',async route=>{
    const name = new URL(route.request().url()).pathname.split('/').at(-1);
    if (name === 'index') return route.fulfill({contentType:'text/html', body:`<div id="host"></div><pre id="log"></pre><div id="result"></div><pre id="sql"></pre><div id="truncated"></div>
      <script type="module">
      import {mountSandbox} from './frame';
      import {bundleProgram,loadSqliteAssets,transpile,loadPythonAssets} from './assets';
      import {createPreview} from './source';
      let dispose;
      window.stopTest = () => { dispose?.(); };
      window.runTest = async (language, source, stdin='', entryPage='index.html') => {
        dispose?.();
        document.querySelector('#log').textContent='';
        document.querySelector('#result').textContent='';
        try {
          document.querySelector('#sql').textContent='';document.querySelector('#truncated').textContent='';
          const files=Array.isArray(source)&&language!=='preview'?Object.fromEntries(source):undefined;
          const entry=files?Object.keys(files)[0]:undefined;
          const code=files?(language==='python'?files[entry]:await bundleProgram(entry,files)):language==='typescript'?await transpile(source):source;
          const assets=language==='python'?await loadPythonAssets():language==='sqlite'?await loadSqliteAssets():undefined;
          const payload=language==='preview'?{...createPreview(entryPage,new Map(source)),language}:{language:language==='typescript'?'javascript':language,source:code,assets,stdin,files,entry};
          dispose=mountSandbox(document.querySelector('#host'),payload,message=>{
            if(message.type==='output')document.querySelector('#log').textContent+=message.text+'\\n';
            else if(message.type==='navigate'&&language==='preview')void window.runTest(language,source,stdin,message.path);
            else if(message.type==='sql')document.querySelector('#sql').textContent=JSON.stringify(message);
            else if(message.type==='truncated')document.querySelector('#truncated').textContent='true';
            else document.querySelector('#result').textContent=message.type;
          },language==='preview');
        } catch(error){document.querySelector('#log').textContent=String(error);document.querySelector('#result').textContent='failed';}
      };
      </script>`});
    if (!name || !['worker','source','assets','frame','registry'].includes(name)) return route.abort();
    const input = await readFile('apps/web/lib/execution/'+name+'.ts','utf8');
    return route.fulfill({contentType:'text/javascript',body:ts.transpileModule(input,{
      compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
    }).outputText});
  });
  await page.goto('/__runtime/index');
  await page.waitForFunction(()=>typeof Reflect.get(window,'runTest')==='function');
}

async function execute(page:Page,language:string,source:string|string[][],stdin='') {
  await page.evaluate(async ([language,source,stdin])=>{
    await Reflect.get(window,'runTest')(language,source,stdin);
  },[language,source,stdin] as const);
}

test('JavaScript output, async operations, syntax errors and clean reruns',async ({page})=>{
  await harness(page);
  await execute(page,'javascript','const numbers=[1,2,3,4,5]; await Promise.resolve(); console.log(numbers.reduce((a,b)=>a+b,0));');
  await expect(page.locator('#log')).toContainText('15');
  await expect(page.locator('#result')).toHaveText('done');
  await execute(page,'javascript','const =');
  await expect(page.locator('#result')).toHaveText('failed');
  await expect(page.locator('#log')).toContainText('SyntaxError');
  await execute(page,'javascript','console.log(prompt())','input test');
  await expect(page.locator('#log')).toContainText('input test');
});

test('TypeScript compiles and reports syntax errors',async ({page})=>{
  const compilerRequests:string[] = [];
  page.on('request',request=>{
    const path = new URL(request.url()).pathname;
    if (path.startsWith('/execution-runtime/esbuild')) compilerRequests.push(path);
  });
  await harness(page);
  expect(compilerRequests).toEqual([]);
  await execute(page,'typescript','function greet(name: string): string {return "Hello, "+name+"!";} console.log(greet("CodeSync"));');
  await expect(page.locator('#log')).toContainText('Hello, CodeSync!');
  await execute(page,'typescript','let thing: = 5');
  await expect(page.locator('#result')).toHaveText('failed');
  await expect(page.locator('#log')).toContainText('current.ts:1:');
  expect(compilerRequests).toEqual(['/execution-runtime/esbuild-browser.js','/execution-runtime/esbuild.wasm']);
});

test('Python prints, reads stdin and reports exceptions',async ({page})=>{
  test.setTimeout(65000);
  await harness(page);
  await execute(page,'python','def factorial(n):\n    return 1 if n <= 1 else n * factorial(n - 1)\nprint(factorial(5))\nprint(input())','python input');
  await expect(page.locator('#log')).toContainText('120',{timeout:35000});
  await expect(page.locator('#log')).toContainText('python input');
  await execute(page,'python','raise ValueError("example failure")');
  await expect(page.locator('#log')).toContainText('ValueError',{timeout:20000});
  await expect(page.locator('#result')).toHaveText('failed');
  await execute(page,'python','from js import fetch');
  await expect(page.locator('#log')).toContainText('ImportError',{timeout:20000});
});

test('busy loop is disposable and worker network and storage are denied',async ({page,baseURL})=>{
  let requests=0;
  await page.route('**/runtime-network-probe',route=>{requests++;return route.fulfill({body:'unexpected'});});
  await harness(page);
  await execute(page,'javascript','while (true) {}');
  await expect(page.locator('#result')).toHaveText('running');
  await page.evaluate(()=>Reflect.get(window,'stopTest')());
  await expect(page.locator('iframe')).toHaveCount(0);
  await execute(page,'javascript',
    'console.log(typeof document, typeof localStorage); try {await fetch('+JSON.stringify(baseURL+'/runtime-network-probe')+');} catch {console.log("network blocked");} try {indexedDB.open("isolation");} catch {console.log("storage blocked");}');
  await expect(page.locator('#log')).toContainText('undefined undefined');
  await expect(page.locator('#log')).toContainText('network blocked');
  await expect(page.locator('#log')).toContainText('storage blocked');
  expect(requests).toBe(0);
});

test('preview applies relative CSS, handles clicks, and removes navigation markup',async ({page})=>{
  let outgoing=0;
  await page.route('**/preview-resource-probe',route=>{outgoing++;return route.fulfill({body:'unexpected'});});
  await harness(page);
  await execute(page,'preview',[
    ['index.html','<link rel="stylesheet" href="./assets/style.css"><button id="go">Go</button><p id="result">Start</p><a target="_top" href="/unsafe">Navigate</a><script src="./assets/app.js"></script>'],
    ['assets/style.css','p { color: rgb(255, 0, 0); background-image:url(/preview-resource-probe); }'],
    ['assets/app.js','document.getElementById("go").addEventListener("click", () => { document.getElementById("result").textContent="Clicked"; console.log("interaction"); });'],
  ]);
  await expect(page.locator('#result')).toHaveText('done');
  const frame = page.frameLocator('iframe');
  await expect(frame.locator('#result')).toHaveCSS('color','rgb(255, 0, 0)');
  await expect(frame.getByRole('link')).toHaveCount(0);
  await frame.getByRole('button',{name:'Go'}).click();
  await expect(frame.locator('#result')).toHaveText('Clicked');
  await expect(page.locator('#log')).toContainText('interaction');
  expect(await page.locator('iframe').getAttribute('sandbox')).toBe('allow-scripts');
  expect(outgoing).toBe(0);
});

test('SQLite executes real SQL, returns aggregate rows and resets on the next run',async({page})=>{
  await harness(page);
  await execute(page,'sqlite',"CREATE TABLE reading(category TEXT,amount INTEGER); INSERT INTO reading VALUES ('A',5),('A',7),('B',4); SELECT category,SUM(amount) AS total FROM reading WHERE amount>4 GROUP BY category;");
  await expect(page.locator('#result')).toHaveText('done');
  expect(await page.locator('#sql').textContent()).toContain('"rows":[["A","12"]]');
  await execute(page,'sqlite','SELECT * FROM reading;');
  await expect(page.locator('#result')).toHaveText('failed');
  await expect(page.locator('#log')).toContainText('no such table');
});

test('SQLite is cancellable and bounds large result sets',async({page})=>{
  await harness(page);
  await execute(page,'sqlite','WITH RECURSIVE nums(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM nums WHERE x<250) SELECT x FROM nums;');
  await expect(page.locator('#result')).toHaveText('done');
  expect(await page.locator('#sql').textContent()).toContain('"truncated":true');
  await execute(page,'sqlite','WITH RECURSIVE nums(x) AS (VALUES(1) UNION ALL SELECT x+1 FROM nums) SELECT count(*) FROM nums;');
  await expect(page.locator('#result')).toHaveText('running');
  await page.evaluate(()=>Reflect.get(window,'stopTest')());
  await expect(page.locator('iframe')).toHaveCount(0);
});

test('JavaScript and TypeScript execute real relative modules',async({page})=>{
  await harness(page);
  await execute(page,'javascript',[['main.js','import {value} from "./helper.js"; await Promise.resolve(); console.log(value + Number(prompt()));'],['helper.js','export const value=5;']],'7');
  await expect(page.locator('#result')).toHaveText('done');
  await expect(page.locator('#log')).toContainText('12');
  await execute(page,'typescript',[['main.ts','import {add} from "./lib/add"; console.log(add(5,7));'],['lib/add.ts','export function add(a:number,b:number):number{return a+b;}']]);
  await expect(page.locator('#result')).toHaveText('done');
  await expect(page.locator('#log')).toContainText('12');
  await execute(page,'typescript',[['main.ts','import "https://example.invalid/external.js";']]);
  await expect(page.locator('#result')).toHaveText('failed');
  await expect(page.locator('#log')).toContainText('selected relative project imports');
});

test('Python resolves selected local files without retaining the filesystem',async({page})=>{
  test.setTimeout(65000);
  await harness(page);
  await execute(page,'python',[['main.py','from helper import add\nprint(add(5, 7))'],['helper.py','def add(left, right):\n    return left + right']]);
  await expect(page.locator('#log')).toContainText('12',{timeout:35000});
  await expect(page.locator('#result')).toHaveText('done');
  await execute(page,'python','import helper');
  await expect(page.locator('#result')).toHaveText('failed',{timeout:25000});
  await expect(page.locator('#log')).toContainText('ModuleNotFoundError');
});

test('console floods are truncated without leaking previous output',async({page})=>{
  await harness(page);
  await execute(page,'javascript','for(let n=0;n<800;n++)console.log("flood "+n);');
  await expect(page.locator('#result')).toHaveText('done');
  await expect(page.locator('#truncated')).toHaveText('true');
  expect((await page.locator('#log').textContent())?.trim().split('\n')).toHaveLength(200);
  await execute(page,'javascript','console.log("fresh")');
  await expect(page.locator('#result')).toHaveText('done');
  await expect(page.locator('#log')).toHaveText('fresh');
});

test('preview requests same-project relative HTML pages inside the sandbox',async({page})=>{
  await harness(page);
  await execute(page,'preview',[['index.html','<nav><a href="./pages/next.html">Next page</a><a href="https://example.invalid/">Exit</a></nav>'],
    ['pages/next.html','<h1>Second page</h1>']]);
  await expect(page.frameLocator('iframe').getByRole('link')).toHaveCount(0);
  await page.frameLocator('iframe').getByRole('button',{name:'Next page'}).click();
  await expect(page.frameLocator('iframe').getByRole('heading',{name:'Second page'})).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/__runtime/index');
});
