"""Fetch and verify the preview's 14 model packages at build time only."""
import hashlib, json, shutil, subprocess, tempfile, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

def install(entry):
    key, item = entry
    output = Path('models')/key
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'package'
        subprocess.run(['curl','--fail','-LsS','--proto','=https','--proto-redir','=https',
          '--retry','3','--connect-timeout','15','--max-time','220','-o',str(path),item['url']],check=True)
        with path.open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest()!=item['sha256']:raise ValueError('Integrity error: '+key)
        with zipfile.ZipFile(path) as z:
            for filename in z.namelist():
                rel=filename.partition('/')[2]
                if rel in ('metadata.json','README.md','sentencepiece.model') or (rel.startswith('model/') and not rel.endswith('/')):
                    if '..' in Path(rel).parts:raise ValueError(key)
                    target=output/rel
                    target.parent.mkdir(parents=True,exist_ok=True)
                    with z.open(filename) as src, target.open('wb') as dst:
                        shutil.copyfileobj(src,dst)
        assert (output/'sentencepiece.model').is_file() and (output/'model/model.bin').is_file()
        print('Verified',key,flush=True)

if __name__=='__main__':
    with ThreadPoolExecutor(max_workers=3) as pool:
        list(pool.map(install,json.loads(Path('models.lock.json').read_text()).items()))
    import engine
    assert len(engine.TARGETS)==7
