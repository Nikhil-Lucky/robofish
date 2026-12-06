"""YOLOX-Nano experiment, using the official Nano architecture."""
import os
from yolox.exp import get_exp

Nano = type(get_exp(None, 'yolox-nano'))

class Exp(Nano):
    def __init__(self):
        super().__init__()
        self.num_classes=1
        self.exp_name='robofish_marine'
        self.data_dir=os.environ['ROBOFISH_DATA']
        self.train_ann='train.json'
        self.val_ann='val.json'
        self.test_ann='test.json'
        self.max_epoch=30
        self.no_aug_epochs=5
        self.warmup_epochs=2
        self.eval_interval=1
        self.data_num_workers=2
        self.save_history_ckpt=False

    def get_dataset(self, cache=False, cache_type='ram'):
        from yolox.data import COCODataset, TrainTransform
        return COCODataset(data_dir=self.data_dir,json_file=self.train_ann,name='train',img_size=self.input_size,preproc=TrainTransform(max_labels=50,flip_prob=self.flip_prob,hsv_prob=self.hsv_prob),cache=cache,cache_type=cache_type)

    def get_eval_dataset(self, **kwargs):
        from yolox.data import COCODataset, ValTransform
        split=os.environ.get('ROBOFISH_EVAL_SPLIT','val')
        if split not in ('val','test'): raise ValueError('Invalid evaluation split')
        return COCODataset(data_dir=self.data_dir,json_file=f'{split}.json',name=split,img_size=self.test_size,preproc=ValTransform(legacy=kwargs.get('legacy',False)))
