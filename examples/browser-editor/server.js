// Local server bridging the circuit-schematic editor (in the browser) and the real
// Scrap Mechanic Blueprints folder on disk: lists blueprints, loads/saves the abstract
// circuit graph as a sidecar file inside each blueprint's own folder, and regenerates
// that blueprint's blueprint.json from the graph on every save -- so editing in the
// browser shows up in-game immediately, the same way editing blueprint.json by hand does.

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { build, loadEnvFile } = require('scrap-logic');
loadEnvFile(path.join(__dirname, '.env')); // .env lives next to server.js, not the cwd you ran it from

const PORT = process.env.PORT || 5177;
// No sensible cross-machine default -- this always lives under a specific Steam user id, e.g.
// %APPDATA%\Axolot Games\Scrap Mechanic\User\User_<your Steam64 id>\Blueprints on Windows. Set
// SM_BLUEPRINTS_DIR in a .env file next to this one (gitignored) or your shell.
const BLUEPRINTS_ROOT = process.env.SM_BLUEPRINTS_DIR;
if(!BLUEPRINTS_ROOT){
  console.error('Set SM_BLUEPRINTS_DIR (in a .env file next to server.js, or your shell) to your Scrap Mechanic Blueprints folder, e.g.:');
  console.error('  %APPDATA%\\Axolot Games\\Scrap Mechanic\\User\\User_<your Steam64 id>\\Blueprints');
  process.exit(1);
}
const CIRCUIT_SIDECAR = 'schematic.json'; // lives inside each blueprint's own folder

const PUBLIC_DIR = path.join(__dirname, 'public');

function send(res, status, body, contentType){
  res.writeHead(status, { 'Content-Type': contentType || 'application/json; charset=utf-8' });
  res.end(body);
}
function sendJson(res, status, obj){ send(res, status, JSON.stringify(obj)); }

function listBlueprintDirs(){
  return fs.readdirSync(BLUEPRINTS_ROOT, { withFileTypes: true })
    .filter(d => d.isDirectory())
    .map(d => d.name);
}

function readDescription(id){
  const p = path.join(BLUEPRINTS_ROOT, id, 'description.json');
  if(!fs.existsSync(p)) return null;
  try{ return JSON.parse(fs.readFileSync(p, 'utf8')); }catch(e){ return null; }
}

function listBlueprints(){
  return listBlueprintDirs().map(id => {
    const desc = readDescription(id);
    if(!desc) return null;
    const dir = path.join(BLUEPRINTS_ROOT, id);
    const hasCircuit = fs.existsSync(path.join(dir, CIRCUIT_SIDECAR));
    return { id, name: desc.name, description: desc.description, hasCircuit };
  }).filter(Boolean);
}

function findDuplicateNames(excludeId){
  const counts = {};
  listBlueprints().forEach(bp => {
    if(bp.id === excludeId) return;
    counts[bp.name] = (counts[bp.name] || 0) + 1;
  });
  return counts;
}

function getBlueprint(id){
  const dir = path.join(BLUEPRINTS_ROOT, id);
  const desc = readDescription(id);
  if(!desc) return null;
  const circuitPath = path.join(dir, CIRCUIT_SIDECAR);
  let circuit = null;
  if(fs.existsSync(circuitPath)){
    try{ circuit = JSON.parse(fs.readFileSync(circuitPath, 'utf8')); }catch(e){ /* ignore */ }
  }
  return { id, name: desc.name, description: desc.description, circuit };
}

function saveCircuit(id, circuit){
  const dir = path.join(BLUEPRINTS_ROOT, id);
  if(!fs.existsSync(path.join(dir, 'description.json'))){
    throw new Error('No such blueprint folder: ' + id);
  }
  const bpObj = build(circuit); // throws on bad node types -- caller catches
  fs.writeFileSync(path.join(dir, CIRCUIT_SIDECAR), JSON.stringify(circuit, null, 2));
  fs.writeFileSync(path.join(dir, 'blueprint.json'), JSON.stringify(bpObj));
}

function createBlueprint(name, circuit){
  const dupes = findDuplicateNames(null);
  const warning = dupes[name] ? ('A blueprint named "' + name + '" already exists -- Scrap Mechanic only shows one of them in the list.') : null;

  const id = crypto.randomUUID();
  const dir = path.join(BLUEPRINTS_ROOT, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'description.json'), JSON.stringify({
    description: '', localId: id, name, type: 'Blueprint', version: 0
  }, null, '\t'));
  const bpObj = build(circuit);
  fs.writeFileSync(path.join(dir, CIRCUIT_SIDECAR), JSON.stringify(circuit, null, 2));
  fs.writeFileSync(path.join(dir, 'blueprint.json'), JSON.stringify(bpObj));
  return { id, warning };
}

function readBody(req){
  return new Promise((resolve, reject) => {
    let chunks = [];
    req.on('data', c => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const MIME = { '.html':'text/html', '.js':'application/javascript', '.css':'text/css', '.json':'application/json' };

function serveStatic(req, res){
  let urlPath = decodeURIComponent(req.url.split('?')[0]);
  if(urlPath === '/') urlPath = '/index.html';
  const filePath = path.join(PUBLIC_DIR, urlPath);
  if(!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()){
    send(res, 404, 'Not found', 'text/plain'); return;
  }
  const ext = path.extname(filePath);
  send(res, 200, fs.readFileSync(filePath), MIME[ext] || 'application/octet-stream');
}

const server = http.createServer(async (req, res) => {
  try{
    const url = req.url.split('?')[0];

    if(url === '/api/blueprints' && req.method === 'GET'){
      return sendJson(res, 200, listBlueprints());
    }

    let m;
    if((m = url.match(/^\/api\/blueprints\/([^\/]+)$/)) && req.method === 'GET'){
      const bp = getBlueprint(m[1]);
      if(!bp) return sendJson(res, 404, { error: 'not found' });
      return sendJson(res, 200, bp);
    }

    if((m = url.match(/^\/api\/blueprints\/([^\/]+)$/)) && req.method === 'PUT'){
      const body = JSON.parse(await readBody(req));
      try{
        saveCircuit(m[1], body.circuit);
        return sendJson(res, 200, { ok: true });
      }catch(e){
        return sendJson(res, 400, { error: e.message });
      }
    }

    if(url === '/api/blueprints' && req.method === 'POST'){
      const body = JSON.parse(await readBody(req));
      if(!body.name) return sendJson(res, 400, { error: 'name is required' });
      try{
        const result = createBlueprint(body.name, body.circuit);
        return sendJson(res, 200, result);
      }catch(e){
        return sendJson(res, 400, { error: e.message });
      }
    }

    serveStatic(req, res);
  }catch(e){
    sendJson(res, 500, { error: e.message });
  }
});

server.listen(PORT, () => {
  console.log('Circuit editor server running at http://localhost:' + PORT);
  console.log('Blueprints folder: ' + BLUEPRINTS_ROOT);
});
