"""Jeffrey, a giraffe: mostly neck, with long eyelashes."""
from kit import SIDES, Toy, ball, tube
from parts import poses

COAT, SPOT, CREAM, HOOF = '#fcc64f', '#cf7c35', '#fdeac2', '#7a4a38'
POSES = poses(neck=1.32, shoulder=(.22, -.05, .56))


def make(mood):
    toy = Toy()
    for name, s, side in SIDES:
        toy.part('head', side(tube([(.13, .02, 1.78), (.155, .02, 1.95)], [.042, .040], n=14)), COAT, voxel=.014, smooth=6)
        toy.part('head', side(ball((.16, .02, 2.0), (.072, .072, .066))), SPOT, voxel=.014, smooth=6)
        ear = toy.part('head', side(ball((.43, .03, 1.68), (.175, .065, .095), (0, -.22, 0))), COAT)
        toy.patch('head', ear, s * .455, 1.685, .10, .046, '#f6a07c', turn=13 * s)
    head = toy.part('head', ball((0, 0, 1.59), (.345, .32, .285)), COAT)
    muzzle = toy.part('head', ball((0, -.22, 1.455), (.265, .20, .165)), CREAM)
    toy.part('head', ball((0, -.13, 1.85), (.085, .10, .07)) + ball((-.055, -.17, 1.81), (.06, .07, .05)) + ball((.055, -.17, 1.81), (.06, .07, .05)), SPOT, voxel=.014, smooth=6)
    toy.eyes('head', head, .205, 1.635, .070, mood)
    if mood not in ('joy', 'sleepy'):
        for s in (-1, 1):
            for a, b in ((.050, .072), (.072, .040)):
                toy.line('head', head, [(s * (.205 + a * .7), 1.635 + b * .8), (s * (.205 + a * 1.25), 1.635 + b * 1.35)], '#2b1a1c', size=.010)
    for s in (-1, 1):
        toy.patch('head', muzzle, s * .085, 1.525, .021, .027, '#b56a3f')
    toy.mouth('head', muzzle, 1.435, .085, mood, size=.013)
    toy.cheeks('head', head, .275, 1.52, .046, '#f7855c')

    trunk = toy.part('body', ball((0, .04, .40), (.33, .29, .35)) + ball((0, .03, .24), (.38, .33, .24)) + tube([(0, .05, .55), (0, .05, 1.0), (0, .03, 1.45)], [.23, .185, .17], n=34), COAT, smooth=16)
    for x, z, w, h, turn in ((-.085, 1.215, .062, .050, 20), (.085, 1.10, .066, .056, -15), (-.075, .965, .070, .058, 10), (.105, .85, .060, .056, 30), (-.14, .755, .055, .050, -20)):
        toy.patch('body', trunk, x, z, w, h, SPOT, turn=turn)
    toy.patch('body', trunk, 0, .40, .20, .245, CREAM)
    for name, s, side in SIDES:
        arm = toy.part(f'arm-{name}', side(tube([(.20, -.05, .60), (.37, -.18, .42)], [.10, .105])), COAT)
        toy.patch(f'arm-{name}', arm, s * .32, .475, .040, .036, SPOT)
        toy.part(f'arm-{name}', side(ball((.40, -.20, .345), (.105, .105, .078), (0, .45, 0))), HOOF)
        leg = toy.part('body', side(tube([(.20, -.12, .17), (.34, -.44, .17)], [.15, .155])), COAT)
        hoof = toy.part('body', side(ball((.36, -.56, .17), (.155, .09, .155))), HOOF)
        toy.line('body', hoof, [(s * .36, .09), (s * .36, .27)], '#4c2a20', size=.012)
    return toy
