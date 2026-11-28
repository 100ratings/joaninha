import pathlib, re, shutil, sys, json, hashlib
app = pathlib.Path(sys.argv[1])
root = pathlib.Path('.')
web = app/'web'
web.mkdir(parents=True,exist_ok=True)
paths = ['index.html','index-version.json','manifest.webmanifest','sw.js','icon-192.png','icon-512.png',
         'chat-test-gpt-2-diag.js','joaninha-list-manager.js','joaninha-work-config.js','joaninha-palavras.js','joaninha-palavras-ptbr.txt']
paths += [str(p) for p in sorted(root.glob('chat-test-gpt-2-listas/*.txt'))]
assert len(paths) >= 31, paths
version=json.loads((root/'index-version.json').read_text())['version']
assert isinstance(version,int) and not isinstance(version,bool) and version > 0
for f in paths:
    target = web/f
    target.parent.mkdir(parents=True,exist_ok=True)
    shutil.copyfile(root/f,target)
source = (root/'index.html').read_text(encoding='utf-8')
assert re.search(r'const GPT_TEST_VERSION\s*=\s*'+str(version)+r'\s*;',source)
changes = [('navigator.serviceWorker','window.__joaninhaNativeWorker'),
           ("'serviceWorker' in navigator",'!!window.__joaninhaNativeWorker'),
           ("location.protocol==='file:'||",''),
           ('location.replace(url.href);','await window.__joaninhaNativeReload();')]
for old,new in changes:
    assert old in source, old
    source=source.replace(old,new)
(web/'index.html').write_text(source,encoding='utf-8')
for f in paths:
    if f!='index.html': assert (web/f).read_bytes()==(root/f).read_bytes(),f
shutil.copyfile('ios/NativeBridge.js',app/'NativeBridge.js')
print('Packaged',len(paths),'original web resources, V'+str(version),'with native-only file/worker integration')
