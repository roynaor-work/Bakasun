"""Quality and container integrity regression checks using synthetic local data."""
import io
import json
import struct
import unittest
from unittest.mock import patch
import numpy as np
from PIL import Image
from audit import SSIM, encode, rebuild_glb, glb_parts, safe_path, ISLAND


class QualityTests(unittest.TestCase):
    def test_ssim_matches_direct_window_definition(self):
        rng=np.random.default_rng(42)
        a=rng.integers(0,256,(17,19,3),dtype=np.uint8)
        b=np.clip(a.astype(int)+rng.integers(-8,9,a.shape),0,255).astype(np.uint8)
        expected=[]
        for channel in range(3):
            windows=[]
            for y in range(3,14):
                for x in range(3,16):
                    aa=a[y-3:y+4,x-3:x+4,channel].astype(float).ravel()
                    bb=b[y-3:y+4,x-3:x+4,channel].astype(float).ravel()
                    ua,ub=aa.mean(),bb.mean();va,vb=aa.var(ddof=1),bb.var(ddof=1)
                    cov=((aa-ua)*(bb-ub)).sum()/48
                    windows.append((2*ua*ub+6.5025)*(2*cov+58.5225)/((ua*ua+ub*ub+6.5025)*(va+vb+58.5225)))
            expected.append(np.mean(windows))
        score=SSIM(Image.fromarray(a)).measure(Image.fromarray(b))
        self.assertAlmostEqual(score,min(expected),places=12)

    def test_identity_and_single_channel_damage(self):
        a=Image.new('RGBA',(16,16),(70,100,130,255))
        self.assertEqual(SSIM(a).measure(a),1)
        b=Image.new('RGBA',(16,16),(5,100,130,255))
        self.assertLess(SSIM(a).measure(b),.98)

    def test_alpha_and_original_size_resize_gate(self):
        checker=(np.indices((32,32)).sum(axis=0)%2*255).astype('uint8')
        a=Image.fromarray(np.stack([checker]*3,axis=-1))
        self.assertLess(SSIM(a).measure(a.resize((16,16),Image.Resampling.LANCZOS)),.98)
        a=Image.new('RGBA',(16,16),(255,100,100,0))
        b=Image.new('RGBA',(16,16),(255,100,100,255))
        self.assertLess(SSIM(a).measure(b),.98)

    def test_early_rejection_is_a_valid_upper_bound(self):
        a=Image.new('RGBA',(16,16),(70,100,130,255))
        b=Image.new('RGBA',(16,16),(5,0,130,255))
        scorer=SSIM(a)
        bound=scorer.measure(b,reject_below=.98)
        self.assertFalse(scorer.last_exact)
        self.assertLess(bound,.98)
        self.assertLessEqual(scorer.measure(b),bound)
        self.assertTrue(scorer.last_exact)
        self.assertEqual(scorer.measure(a,reject_below=.98),1)
        self.assertTrue(scorer.last_exact)

    def test_lossless_keeps_hidden_rgb_and_opaque_alpha(self):
        rng=np.random.default_rng(1)
        a=Image.fromarray(rng.integers(0,256,(20,20,4),dtype='uint8'))
        data=encode(a,'WEBP',lossless=True)
        self.assertEqual(SSIM(a).measure(Image.open(io.BytesIO(data))),1)
        rgb=Image.new('RGB',(20,20),(4,7,9))
        self.assertEqual(SSIM(rgb.convert('RGBA')).measure(Image.open(io.BytesIO(encode(rgb,'PNG')))),1)

    def test_paths_cannot_escape_or_use_network(self):
        for name in ['https://example.com/a.png','../../a.png','//example.com/a.png','a.png?q=1']:
            with self.assertRaises(ValueError):safe_path(name)
        self.assertEqual(safe_path('assets/a.png'),ISLAND/'assets/a.png')


class ContainerTests(unittest.TestCase):
    def fixture(self):
        old=encode(Image.new('RGB',(12,12),(10,20,30)),'PNG')
        padded=old+b'\0'*((-len(old))%4)
        binary=b'VERTEXDATA123456'+padded+b'MESHOPT-COMPRESS'
        doc={'asset':{'version':'2.0'},'buffers':[{'byteLength':len(binary)}],
             'bufferViews':[{'buffer':0,'byteOffset':0,'byteLength':16},
                            {'buffer':0,'byteOffset':16,'byteLength':len(old)},
                            {'buffer':0,'byteOffset':16+len(padded),'byteLength':16,
                             'extensions':{'EXT_meshopt_compression':{'buffer':0,'byteOffset':16+len(padded),'byteLength':16}}}],
             'images':[{'bufferView':1,'mimeType':'image/png'}],
             'textures':[{'source':0}], 'materials':[{'pbrMetallicRoughness':{'baseColorTexture':{'index':0}}}]}
        j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
        chunks=struct.pack('<II',len(j),0x4E4F534A)+j+struct.pack('<II',len(binary),0x004E4942)+binary
        return struct.pack('<4sII',b'glTF',2,len(chunks)+12)+chunks

    def test_repack_preserves_geometry_and_moves_meshopt_offsets(self):
        original=self.fixture()
        candidate=encode(Image.new('RGB',(12,12),(10,20,30)),'WEBP',lossless=True)
        result=rebuild_glb(original,{0:candidate})
        doc,chunks=glb_parts(result);binary=chunks[0][1]
        self.assertEqual(binary[:16],b'VERTEXDATA123456')
        view=doc['bufferViews'][2]
        self.assertEqual(binary[view['byteOffset']:view['byteOffset']+16],b'MESHOPT-COMPRESS')
        self.assertEqual(view['byteOffset'],view['extensions']['EXT_meshopt_compression']['byteOffset'])
        self.assertEqual(doc['textures'][0]['extensions']['EXT_texture_webp']['source'],0)
        self.assertIn('EXT_texture_webp',doc['extensionsRequired'])
        image=doc['bufferViews'][1]
        self.assertEqual(binary[image['byteOffset']:image['byteOffset']+image['byteLength']],candidate)

    def test_webp_to_png_restores_core_texture_source(self):
        original=self.fixture()
        im=Image.new('RGB',(12,12),(10,20,30))
        webp=rebuild_glb(original,{0:encode(im,'WEBP',lossless=True)})
        png=rebuild_glb(webp,{0:encode(im,'PNG')})
        doc,chunks=glb_parts(png)
        self.assertEqual(doc['textures'][0],{'source':0})
        self.assertNotIn('extensionsRequired',doc)
        self.assertNotIn('extensionsUsed',doc)
        self.assertEqual(doc['images'][0]['mimeType'],'image/png')

    def test_bad_header_rejected(self):
        b=bytearray(self.fixture());b[8:12]=struct.pack('<I',4)
        with self.assertRaises(ValueError):glb_parts(b)


if __name__=='__main__':unittest.main()
