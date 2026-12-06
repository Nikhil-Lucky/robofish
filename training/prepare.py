"""Convert SeaClear COCO to one-class COCO, with site-camera folder isolation."""
import argparse
import json
import random
import shutil
from collections import defaultdict
from pathlib import Path, PurePosixPath


def prepare(annotations, image_root, output, debris_names=None):
    data = json.loads(Path(annotations).read_text(encoding='utf-8'))
    root, out = Path(image_root).resolve(), Path(output).resolve()
    if out.exists():
        raise ValueError('Output must not exist; choose a new directory')
    debris = {c['id'] for c in data['categories'] if c.get('supercategory', '').strip().lower() == 'debris'}
    if debris_names is not None:
        known={c['name']: c['id'] for c in data['categories']}
        missing=set(debris_names)-known.keys()
        if missing: raise ValueError(f'Unknown category names: {sorted(missing)}')
        debris={known[name] for name in debris_names}
    if not debris:
        raise ValueError('No debris supercategory found. Inspect the source category metadata before training.')
    groups = defaultdict(list)
    sources = {}
    for img in data['images']:
        rel = PurePosixPath(img['file_name'].replace('\\', '/'))
        src = (root / str(rel)).resolve()
        if not src.is_relative_to(root) or not src.is_file():
            raise ValueError(f'Missing or invalid image: {src}')
        if len(rel.parts) < 2:
            raise ValueError('Site-camera folder names required in COCO file_name for group split')
        if img['id'] in sources:
            raise ValueError('Duplicate image ID')
        sources[img['id']] = src
        groups[str(rel.parent)].append(img)
    keys = sorted(groups)
    if len(keys) < 3:
        raise ValueError('At least three distinct site-camera groups are required')
    random.Random(42).shuffle(keys)
    n = max(1, round(len(keys)*.15))
    split_groups = {'test': keys[:n], 'val': keys[n:2*n], 'train': keys[2*n:]}
    anns = defaultdict(list)
    for a in data['annotations']:
        if a['category_id'] in debris and not a.get('iscrowd', 0):
            anns[a['image_id']].append(a)
    prepared = {}
    for split, group_names in split_groups.items():
        images, boxes = [], []
        for group in group_names:
            for img in groups[group]:
                old = img['id']; new = len(images)+1
                filename = f'{new:07d}{sources[old].suffix.lower()}'
                images.append((dict(img, id=new, file_name=filename), sources[old]))
                for ann in anns[old]:
                    x,y,w,h = map(float, ann['bbox'])
                    x1,y1=max(0,x),max(0,y); x2,y2=min(img['width'],x+w),min(img['height'],y+h)
                    if x2>x1 and y2>y1:
                        boxes.append(dict(id=len(boxes)+1,image_id=new,category_id=1,bbox=[x1,y1,x2-x1,y2-y1],area=(x2-x1)*(y2-y1),iscrowd=0,segmentation=[]))
        if not images or not boxes:
            raise ValueError(f'{split} has no debris examples; inspect group assignment')
        prepared[split]=(images,boxes)
    (out/'annotations').mkdir(parents=True)
    summary={}
    for split,(images,boxes) in prepared.items():
        folder=out/split; folder.mkdir()
        for img,source in images:
            shutil.copyfile(source,folder/img['file_name'])
        (out/'annotations'/f'{split}.json').write_text(json.dumps(dict(info=data.get('info',{}),licenses=data.get('licenses',[]),images=[img for img,_ in images],annotations=boxes,categories=[dict(id=1,name='marine debris',supercategory='debris')])),encoding='utf-8')
        summary[split]={'images':len(images),'boxes':len(boxes),'groups':split_groups[split]}
    (out/'split_summary.json').write_text(json.dumps(summary,indent=2),encoding='utf-8')
    print(json.dumps(summary,indent=2))
    return summary

if __name__=='__main__':
    p=argparse.ArgumentParser(); p.add_argument('--annotations',required=True); p.add_argument('--images',required=True); p.add_argument('--output',required=True); p.add_argument('--debris-names',help='Optional JSON file containing exact debris category names')
    a=p.parse_args(); prepare(a.annotations,a.images,a.output,json.loads(Path(a.debris_names).read_text()) if a.debris_names else None)
