"""Pugly, a pug: enormous eyes, a dark muzzle, dark floppy ears and a worried forehead."""
from kit import SIDES, Toy, ball, tube
from parts import curl, poses, sit

FAWN, DARK, PALE, FOLD = '#f0c184', '#54413f', '#fbe0b4', '#cd9553'
POSES = poses()


def make(mood):
    toy = Toy()
    head = toy.part('head', ball((0, 0, 1.23), (.58, .48, .50)), FAWN)
    for name, s, side in SIDES:
        toy.part('head', side(tube([(.36, -.04, 1.60), (.56, -.10, 1.55), (.64, -.18, 1.32)], [.10, .135, .06], n=34, flat=.55)), DARK)
    muzzle = toy.part('head', ball((0, -.33, 1.045), (.30, .22, .215)), DARK)
    toy.part('head', ball((0, -.545, 1.155), (.085, .05, .055)), '#241a1b', voxel=.012, smooth=5)
    toy.eyes('head', head, .325, 1.285, .112, mood)
    toy.mouth('head', muzzle, 1.035, .115, mood, color='#e9b5a0', stem=1.10)
    if mood in ('happy', 'think'):
        toy.patch('head', muzzle, 0, .955, .045, .055, '#ff8595', lift=.012)
    for z, w in ((1.555, .15), (1.485, .09)):
        toy.line('head', head, [(-w, z - .03), (0, z), (w, z - .03)], FOLD, size=.013)
    toy.cheeks('head', head, .455, 1.09, .062, '#f3957a')
    toy.part('body', curl(.60, .24, .52, .20), FAWN, voxel=.011, smooth=3)
    sit(toy, FAWN, belly=PALE, pad=DARK)
    return toy
