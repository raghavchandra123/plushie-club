"""Brock, a bulldog: big white jowls, two little teeth and a grumpy brow."""
import math

from kit import SIDES, Toy, ball, tube
from parts import poses, sit

WHITE, TAN = '#f8e6ca', '#d6803d'
POSES = poses()


def make(mood):
    toy = Toy()
    head = toy.part('head', ball((0, 0, 1.22), (.60, .48, .47)), TAN)
    for name, s, side in SIDES:
        toy.part('head', side(tube([(.34, .0, 1.56), (.55, -.05, 1.68), (.69, -.14, 1.54)], [.12, .115, .045], n=34, flat=.55)), TAN)
    toy.patch('head', head, 0, 1.40, .105, .235, WHITE, edge=lambda a: 1 + .35 * max(0, -math.sin(a)))
    toy.eyes('head', head, .31, 1.29, .088, mood)
    if mood in ('happy', 'shh', 'joy'):
        for s in (-1, 1):
            toy.line('head', head, [(s * .245, 1.445), (s * .32, 1.468), (s * .385, 1.462)], '#6b3517', size=.018)
    jowls = toy.part('head', ball((.17, -.30, 1.0), (.27, .23, .215)) + ball((-.17, -.30, 1.0), (.27, .23, .215)) + ball((0, -.34, 1.06), (.16, .18, .13)), WHITE, smooth=8)
    toy.part('head', ball((0, -.535, 1.145), (.105, .055, .066)), '#2f2224', voxel=.012, smooth=5)
    toy.mouth('head', jowls, .985, .20, mood, stem=1.09)
    if mood != 'shh':
        for s in (-1, 1):
            low = jowls.front(s * .10, .925)[0]
            toy.part('head', tube([low + [0, .004, 0], low + [0, .0, .058]], [.033, .022], n=10, flat=.6), '#ffffff', voxel=.008, smooth=4)
    toy.cheeks('head', head, .50, 1.12, .058, '#ee6d4c')
    sit(toy, WHITE, pad='#e9a08c')
    return toy
