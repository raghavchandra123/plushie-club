"""Jasper, a Chow Chow: a cloud of a ruff, tiny ears and a blue tongue."""
import math

from kit import SIDES, Toy, ball, tube
from parts import poses, sit

COAT, PALE = '#e08c49', '#f9d8aa'
POSES = poses(neck=.80)


def make(mood):
    toy = Toy()
    for name, s, side in SIDES:
        ear = toy.part('head', side(tube([(.30, .0, 1.58), (.40, -.02, 1.75)], [.15, .095], flat=.6)), COAT)
        toy.patch('head', ear, s * .385, 1.725, .052, .060, PALE, turn=-25 * s)
    ruff = ball((0, .04, 1.30), (.50, .40, .45))
    for i in range(12):
        a = math.radians(-222 + i * 264 / 11)
        ruff += ball((.50 * math.cos(a), .0, 1.17 + .43 * math.sin(a)), (.20, .22, .19))
    toy.part('head', ruff, COAT, smooth=6)
    head = toy.part('head', ball((0, -.13, 1.25), (.52, .40, .455)), COAT)
    muzzle = toy.part('head', ball((0, -.42, 1.08), (.25, .18, .175)), PALE)
    toy.part('head', ball((0, -.575, 1.175), (.078, .045, .052)), '#2f2224', voxel=.012, smooth=5)
    toy.eyes('head', head, .255, 1.31, .088, mood)
    toy.mouth('head', muzzle, 1.08, .095, mood, stem=1.13)
    if mood in ('happy', 'think', 'joy'):
        toy.patch('head', muzzle, 0, 1.005, .042, .050, '#5568c4', lift=.016)
    toy.cheeks('head', head, .36, 1.13, .055, '#ee6a42')
    sit(toy, COAT, belly=PALE, pad='#5e4252')
    return toy
