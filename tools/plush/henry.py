"""Mr. Henry, a Highland cow: a big shaggy fringe, wide horns and a cream muzzle."""
from kit import SIDES, Toy, ball, tube
from parts import poses, sit

COAT, FRINGE, CREAM, HORN, HOOF, PINK = '#e67a30', '#f49c48', '#fbdfba', '#f8e3bd', '#7a4a38', '#f7a08c'
POSES = poses()


def make(mood):
    toy = Toy()
    for name, s, side in SIDES:
        toy.part('head', side(tube([(.36, .06, 1.58), (.66, .04, 1.62), (.83, .02, 1.88)], [.115, .105, .045], n=40)), HORN)
        ear = toy.part('head', side(ball((.68, .02, 1.33), (.215, .085, .125), (0, .30, 0))), COAT)
        toy.patch('head', ear, s * .71, 1.325, .125, .062, PINK, turn=-17 * s)
    head = toy.part('head', ball((0, 0, 1.21), (.57, .48, .50)), COAT)
    muzzle = toy.part('head', ball((0, -.31, .985), (.375, .25, .235)), CREAM)
    for s in (-1, 1):
        toy.patch('head', muzzle, s * .125, 1.075, .036, .048, '#a5583f')
    toy.eyes('head', head, .325, 1.255, .092, mood)
    toy.mouth('head', muzzle, .945, .12, mood)
    toy.cheeks('head', head, .445, 1.09, .07, '#ee5f3c')
    for x, tip, low, size in ((-.30, -.40, 1.42, .13), (.30, .40, 1.42, .13), (-.15, -.19, 1.32, .15), (.15, .19, 1.32, .15), (0, .02, 1.25, .16)):
        top, mid, end = head.front(x * .7, 1.60)[0], head.front((x + tip) / 2, 1.50)[0], head.front(tip, low)[0]
        toy.part('head', tube([top + [0, .06, .03], mid + [0, -.03, 0], end + [0, -.035, 0]], [size, size * .92, .022], n=34), FRINGE)
    sit(toy, COAT, hoof=HOOF, split='#4c2a20')
    return toy
