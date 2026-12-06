import unittest, tempfile, json
from pathlib import Path
from prepare import prepare

class PrepareTest(unittest.TestCase):
    def test_group_split_and_filter(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp); images=[]; anns=[]
            for i in range(6):
                f=root/f'group{i//2}'/f'{i}.jpg';f.parent.mkdir(exist_ok=True);f.write_bytes(b'fixture')
                images.append(dict(id=i,file_name=str(f.relative_to(root)),width=100,height=100))
                anns.extend([dict(id=i*2,image_id=i,category_id=10,bbox=[-2,10,15,20]),dict(id=i*2+1,image_id=i,category_id=20,bbox=[10,10,20,20])])
            a=root/'dataset.json';a.write_text(json.dumps(dict(images=images,annotations=anns,categories=[dict(id=10,name='bottle_plastic',supercategory='debris'),dict(id=20,name='animal_fish',supercategory='bio')])))
            out=root/'prepared';summary=prepare(a,root,out)
            groups=[g for split in summary.values() for g in split['groups']]
            self.assertEqual(len(groups),len(set(groups)))
            for split in summary:
                d=json.loads((out/'annotations'/f'{split}.json').read_text())
                self.assertEqual(len(d['images']),2);self.assertEqual(len(d['annotations']),2)
                self.assertTrue(all(a['category_id']==1 and a['bbox']==[0,10,13,20] for a in d['annotations']))
            with self.assertRaises(ValueError): prepare(a,root,out)

if __name__=='__main__': unittest.main()
