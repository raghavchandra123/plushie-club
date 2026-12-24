"""Peter, a pig: round and rosy, with a big snout and a curly tail."""
from kit import SIDES, Toy, ball, tube
from parts import curl, poses, sit

PINK, SNOUT, DEEP, PALE = '#fba3b0', '#f77f94', '#c9506c', '#fdc9cd'
POSES = poses()


def make(mood):
    toy = Toy()
    for name, s, side in SIDES:
        toy.part('head', side(tube([(.34, .0, 1.56), (.50, -.05, 1.73), (.60, -.16, 1.62)], [.15, .115, .04], n=34, flat=.55)), SNOUT)
    head = toy.part('head', ball((0, 0, 1.22), (.58, .48, .49)), PINK)
    snout = toy.part('head', ball((0, -.46, 1.135), (.195, .095, .145)), SNOUT)
    for s in (-1, 1):
        toy.patch('head', snout, s * .070, 1.145, .029, .048, DEEP)
    toy.eyes('head', head, .315, 1.285, .092, mood)
    toy.mouth('head', head, .935, .095, mood)
    toy.cheeks('head', head, .435, 1.10, .078, '#f7627f')
    toy.part('body', curl(.66, .22, .42, .16, thick=(.044, .026)), SNOUT, voxel=.009, smooth=3)
    sit(toy, PINK, belly=PALE, hoof='#e2708a', split='#a83c58')
    return toy
