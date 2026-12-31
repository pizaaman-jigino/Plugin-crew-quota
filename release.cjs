'use strict';
// Reproducible, uncompressed ZIP. The only runtime payload is the hand-listed app and checked skill files.
const fs=require('node:fs'),path=require('node:path'),{crc32}=require('node:zlib');
const {load,sha,ensure}=require('./lib/manifest.cjs');
const name='Plugin-crew-quota-v1.3.1', filename=name+'.zip';
const shell=['README.md','RELEASES.md','SECURITY.md','guide.md','preferences.md','LICENSE','install.cjs','install-macos.command','install-windows.cmd','manifest.json','lib/manifest.cjs','lib/settings-menu.cjs','lib/assignment-menu.cjs'];
function files(root=__dirname){
  const index=new Map();
  for(const n of shell){
    const p=path.join(root,n),st=fs.lstatSync(p);
    ensure(st.isFile()&&!st.isSymbolicLink()&&st.nlink===1&&st.size<=1048576);
    index.set(n,fs.readFileSync(p));
  }
  for(const [n,content] of Object.entries(load(root)))index.set('skills/'+n,content);
  return index;
}
function archive(root=__dirname,platform){
  ensure(platform===undefined||platform==='windows');
  const folder=platform?name+'-windows':name;
  const index=files(root),local=[],dir=[];
  if(platform==='windows')index.delete('install-macos.command');
  let offset=0;
  for(const n of [...index.keys()].sort()){
    const data=index.get(n),id=Buffer.from(folder+'/'+n);
    const head=Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50,0);head.writeUInt16LE(20,4);
    head.writeUInt16LE(0x800,6);head.writeUInt16LE(33,12);
    head.writeUInt32LE(crc32(data),14);head.writeUInt32LE(data.length,18);head.writeUInt32LE(data.length,22);
    head.writeUInt16LE(id.length,26);
    const central=Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(0x0314,4);
    head.copy(central,6,4,30);
    central.writeUInt32LE((n.endsWith('.command')?0o100755:0o100644)*65536,38);
    central.writeUInt32LE(offset,42);
    local.push(head,id,data);dir.push(central,id);offset+=head.length+id.length+data.length;
  }
  const c=Buffer.concat(dir),end=Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(index.size,8);end.writeUInt16LE(index.size,10);
  end.writeUInt32LE(c.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...local,c,end]);
}
function build(out,platform){
  const zip=archive(__dirname,platform),sum=sha(zip);
  const filename=platform?name+'-windows.zip':name+'.zip';
  fs.mkdirSync(out,{recursive:true});
  const target=path.join(out,filename);
  const data=[[target,zip],[target+'.sha256',Buffer.from(sum+'  '+filename+'\n')]];
  for(const [f,b] of data){
    const st=fs.lstatSync(f,{throwIfNoEntry:false});
    if(st)ensure(st.isFile()&&st.nlink===1&&fs.readFileSync(f).equals(b),'输出文件有差异，请换用空目录。 / Output differs. Choose an empty folder.');
  }
  for(const [f,b] of data)if(!fs.existsSync(f))fs.writeFileSync(f,b,{flag:'wx'});
  return {filename,sha256:sum,bytes:zip.length};
}
if(require.main===module){
  // Keep the original two-platform archive available for compatibility checks.
  ensure(process.argv.length===3||(process.argv.length===4&&process.argv[3]==='windows'),
    'Windows: node release.cjs dist windows | macOS: source/build-release.sh');
  console.log(JSON.stringify(build(path.resolve(process.argv[2]),process.argv[3])));
}
module.exports={archive,files,build,name,filename};
