"""Kenny, a koala: huge round ears and a big dark nose."""
from kit import SIDES, Toy, ball
from parts import poses, sit

GREY, SNOW, NOSE = '#9fa8bb', '#f7f3f1', '#40384a'
POSES = poses()


def make(mood):
    toy = Toy()
    for name, s, side in SIDES:
        ear = toy.part('head', side(ball((.58, .02, 1.50), (.27, .12, .265))), GREY)
        toy.patch('head', ear, s * .60, 1.49, .175, .17, SNOW)
    head = toy.part('head', ball((0, 0, 1.21), (.56, .48, .48)), GREY)
    toy.patch('head', head, 0, .985, .22, .125, SNOW)
    toy.part('head', ball((0, -.475, 1.215), (.10, .065, .155), (-.10, 0, 0)), NOSE)
    toy.eyes('head', head, .285, 1.245, .080, mood)
    toy.mouth('head', head, .985, .085, mood, stem=1.045)
    toy.cheeks('head', head, .415, 1.10, .068, '#f38f9b')
    sit(toy, GREY, belly=SNOW, pad='#6d6478')
    return toy
