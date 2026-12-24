"""The body and the poses most of the plushies share."""
import math

from kit import SIDES, ball, tube


def poses(neck=.85, shoulder=(.30, -.06, .70), lift=95):
    x, y, z = shoulder
    pivot = (0, 0, neck)
    return {
        'joy': {'arm-l': ((x, y, z), (0, -lift, 0), (0, 0, 0)), 'arm-r': ((-x, y, z), (0, lift, 0), (0, 0, 0))},
        'oops': {'head': (pivot, (5, 0, 0), (0, 0, -.02))},
        'sleepy': {'head': (pivot, (6, 7, 0), (0, 0, -.02))},
        'think': {'head': (pivot, (-3, -8, 0), (0, 0, 0))},
    }


def sit(toy, coat, belly=None, hoof=None, split=None, pad=None):
    """A little sitting body, with hooves (and the colour of their split) or with paw pads."""
    body = toy.part('body', ball((0, .04, .46), (.40, .34, .42)) + ball((0, .03, .26), (.44, .37, .26)), coat)
    if belly:
        toy.patch('body', body, 0, .47, .27, .31, belly)
    for name, s, side in SIDES:
        toy.part(f'arm-{name}', side(tube([(.30, -.06, .70), (.45, -.20, .50)], [.125, .135])), coat)
        toy.part(f'arm-{name}', side(ball((.475, -.225, .43), (.13, .13, .095 if hoof else .11), (0, .45, 0))), hoof or coat)
        toy.part('body', side(tube([(.24, -.12, .19), (.30, -.42, .19)], [.185, .185])), coat)
        foot = toy.part('body', side(ball((.31, -.56, .19), (.175, .10, .175))), hoof or coat)
        if split:
            toy.line('body', foot, [(s * .31, .10), (s * .31, .30)], split, size=.013)
        if pad:
            toy.patch('body', foot, s * .31, .155, .078, .062, pad)
            for a in (-1, 0, 1):
                toy.patch('body', foot, s * .31 + a * .068, .265 - abs(a) * .022, .027, .030, pad)
    return body


def curl(x, y, z, size, turns=1.55, thick=(.062, .034)):
    """A tail rolled up like a cinnamon bun, growing out of the back."""
    root = [(x - size * (2 - 1.26 * k), y, z - size * (.8 - .125 * k)) for k in (0, .2, .4, .6, .8)]
    points = root + [(x + size * (1 - .86 * k) * math.cos(a), y - .06 * k, z + size * (1 - .86 * k) * math.sin(a)) for k, a in ((i / 23, -2.4 + i / 23 * turns * 2 * math.pi) for i in range(24))]
    return tube(points, thick, n=90)
