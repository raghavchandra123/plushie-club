"""Mr. Green Dinosaur: a big soft snout, a cream tummy and orange spikes."""
from kit import Toy, ball, tube
from parts import poses, sit

GREEN, TUMMY, SPIKE = '#62b945', '#fbe9a6', '#fb9232'
POSES = poses(lift=80)


def make(mood):
    toy = Toy()
    for points, radii in (([(0, .0, 1.62), (0, .02, 1.95)], [.17, .045]), ([(.25, .03, 1.55), (.36, .05, 1.80)], [.14, .04]), ([(-.25, .03, 1.55), (-.36, .05, 1.80)], [.14, .04])):
        toy.part('head', tube(points, radii, flat=.6), SPIKE)
    head = toy.part('head', ball((0, 0, 1.28), (.50, .46, .43)) + ball((0, -.20, 1.05), (.54, .40, .29)), GREEN, smooth=22)
    toy.eyes('head', head, .285, 1.385, .092, mood)
    for s in (-1, 1):
        toy.patch('head', head, s * .085, 1.195, .022, .028, '#2f7a2a')
    toy.mouth('head', head, 1.01, .19, mood)
    toy.cheeks('head', head, .40, 1.13, .072, '#f78f6b')
    toy.part('body', tube([(.18, .22, .22), (.55, .20, .17), (.80, .08, .26), (.88, .0, .44)], [.22, .17, .11, .045], n=40), GREEN)
    for points in ([(.58, .14, .30), (.62, .13, .47)], [(.80, .05, .38), (.72, .04, .52)]):
        toy.part('body', tube(points, [.075, .025], flat=.6), SPIKE, voxel=.012, smooth=6)
    sit(toy, GREEN, belly=TUMMY, pad=TUMMY)
    return toy
