import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { personas, seed, view, projectFor, listProjects, apply } from './workflow.mjs';

const assets = new Map(['index.html','app.js','style.css'].map((name,i)=>[
  i?'/'+name:'/', [readFileSync(new URL(name,import.meta.url)),['html','javascript','css'][i]]
]));

async function body(req) {
  if(req.headers['content-type']!=='application/json') return null;
  let bytes=0;
  const chunks=[];
  for await (const chunk of req) {
    bytes+=chunk.length;
    if(bytes>8192) return null;
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString()); }
  catch { return null; }
}

export function workspace() {
  const projects=seed();
  const sessions=new Map();
  return createServer(async (req,res)=>{
    const host=`127.0.0.1:${req.socket.localPort}`;
    const send=(status,data)=>{
      res.writeHead(status,{'Content-Type':'application/json'});
      res.end(JSON.stringify(data));
    };
    res.setHeader('Cache-Control','no-store');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
    if (req.headers.host!==host || (req.headers.origin && req.headers.origin!=='http://'+host))
      return send(403,{error:'Local requests only.'});

    const {method,url}=req;
    if(method==='GET' && assets.has(url)) {
      const [content,type]=assets.get(url);
      res.writeHead(200,{'Content-Type':`text/${type}; charset=utf-8`});
      return res.end(content);
    }

    try {
      const input=method==='POST' ? await body(req) : null;
      if(method==='POST' && !input) return send(400,{error:'Expected JSON.'});
      const key=`demo${req.socket.localPort}`;
      const cookie=req.headers.cookie?.split('; ').find(c=>c.startsWith(key+'='))?.split('=')[1];
      if(url==='/persona' && method==='POST') {
        // Explicit, freely selectable demo identities. Not a login system.
        const person=personas.find(p=>p.id===input.id);
        if(!person) return send(400,{error:'Unknown persona.'});
        sessions.delete(cookie);
        const sid=randomUUID();
        sessions.set(sid,person);
        res.setHeader('Set-Cookie',`${key}=${sid}; HttpOnly; SameSite=Strict; Path=/`);
        return send(200,{ok:true});
      }
      const actor=sessions.get(cookie);
      if(method==='GET' && url==='/workspace')
        return send(200,{personas,actor,projects:actor?listProjects(projects,actor):[]});
      if(!actor) return send(401,{error:'Select a demo role.'});
      const id=url.match(/^\/projects\/([a-z]+)$/)?.[1];
      if(id && method==='GET') return send(200,view(projectFor(projects,actor,id)));
      if(id && method==='POST') return send(200,apply(projects,actor,id,input));
      return send(404,{error:'Not found.'});
    } catch(error) {
      send(error.status||500,{error:error.status?error.message:'Unexpected error.'});
    }
  });
}

if (import.meta.url===pathToFileURL(process.argv[1]).href) {
  workspace().listen(4179,'127.0.0.1',()=>console.log('Open http://127.0.0.1:4179'));
}
