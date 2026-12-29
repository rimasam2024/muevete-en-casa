# Genera los dibujos: python tools/dibujos.py img
import sys
out = sys.argv[1]
def L(*p, w=34, o=1):
    return f'<polyline points="{" ".join(f"{x},{y}" for x,y in p)}" fill="none" stroke="#fff" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" opacity="{o}"/>'
def head(x,y): return f'<circle cx="{x}" cy="{y}" r="34" fill="#fff"/>'
def arrow(x1,y1,x2,y2):
    import math
    a=math.atan2(y2-y1,x2-x1); h=22
    pts=[(round(x2-h*math.cos(a-.6)),round(y2-h*math.sin(a-.6))),(x2,y2),(round(x2-h*math.cos(a+.6)),round(y2-h*math.sin(a+.6)))]
    return L((x1,y1),(x2,y2),w=10)+L(*pts,w=10)
floor = L((60,460),(452,460),w=8,o=.45)
def chair(x=150): return L((x,150),(x,320),(x+150,320),w=14,o=.45)+L((x+8,320),(x+8,455),w=14,o=.45)+L((x+142,320),(x+142,455),w=14,o=.45)
def seated(knee=(330,300), foot=(345,440), toe=(385,440), heel=None):
    torso = L((195,295),(200,165))
    arm = L((200,185),(225,250),(285,285),w=24)
    leg = L((195,295),knee,heel or foot,toe)
    return torso+head(203,105)+leg+arm
def svg(name, *parts):
    open(f'{out}/{name}.svg','w',newline='\n').write('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">'+''.join(parts)+'</svg>\n')

still = L((195,295),(318,312),(322,440),(362,440),o=.4)
svg('marcha-sentada-1', floor, chair(), seated())
svg('marcha-sentada-2', floor, chair(), still, seated((325,235),(350,375),(385,385)), arrow(420,300,420,215))
svg('talones-sentada-1', floor, chair(), seated())
svg('talones-sentada-2', floor, chair(), seated((335,265),(375,440),(385,442),heel=(350,400)), arrow(300,430,300,365))
svg('puntas-sentada-1', floor, chair(), seated())
svg('puntas-sentada-2', floor, chair(), seated(toe=(385,400)), arrow(425,440,425,375))
svg('extension-rodilla-1', floor, chair(), seated())
svg('extension-rodilla-2', floor, chair(), still, seated((330,300),(445,292),(455,252)), arrow(440,420,465,345))

def front(knees, pillow=None, band=False):
    body = L((256,300),(256,165))+head(256,105)+L((236,185),(190,260),(205,310),w=22)+L((276,185),(322,260),(307,310),w=22)
    seat = L((130,330),(382,330),w=14,o=.45)+L((140,330),(140,455),w=14,o=.45)+L((372,330),(372,455),w=14,o=.45)
    legs = L((236,310),(256-knees,345),(196,450),(176,452))+L((276,310),(256+knees,345),(316,450),(336,452))
    p = f'<ellipse cx="256" cy="345" rx="{pillow}" ry="34" fill="#f2b441"/>' if pillow else ''
    b = L((256-knees-4,345),(256+knees+4,345),w=16).replace('#fff','#f2b441') if band else ''
    return floor+seat+body+p+legs+b
svg('apretar-cojin-1', front(70, 48))
svg('apretar-cojin-2', front(48, 26), arrow(120,345,170,345), arrow(392,345,342,345))

def standing(lift):
    y=-lift
    c = L((340,230),(340,455),w=14,o=.45)+L((340,320),(440,320),w=14,o=.45)+L((440,320),(440,455),w=14,o=.45)
    fig = head(230,80+y)+L((228,140+y),(225,265+y))+L((228,160+y),(280,220+y),(338,232),w=24)+L((225,265+y),(228,358+y),(225,445+y),(262,450))
    return floor+c+fig
svg('talones-pie-1', standing(0))
svg('talones-pie-2', standing(34), arrow(140,430,140,340))

def stand_up(sit):
    if sit: return floor+chair(120)+L((175,295),(235,180))+head(268,130)+L((175,295),(300,305),(285,440),(325,440))+L((225,200),(245,262),(285,292),w=24)
    return floor+chair(120)+L((300,255),(300,135))+head(303,77)+L((300,255),(305,350),(292,445),(332,445))+L((302,155),(318,215),(322,270),w=24)
svg('sentarse-1', stand_up(True))
svg('sentarse-2', stand_up(False), arrow(440,330,440,180))

step = L((300,455),(300,412),(450,412),(450,455),w=14,o=.45)
wall = L((465,90),(465,455),w=14,o=.45)
arms = lambda x,y: L((x,y),(x+14,y+75),(x+22,y+140),w=22)
svg('escalon-1', floor, step, wall, head(230,75), L((230,135),(230,260)), L((230,260),(232,355),(228,445),(262,450)), L((230,260),(310,320),(320,405),(352,408)), arms(230,155))
svg('escalon-2', floor, step, wall, head(340,44), L((340,92),(340,217)), L((340,217),(342,312),(338,402),(372,406)), L((340,217),(362,308),(368,402),(402,406),o=.4), arms(340,112), arrow(150,350,205,270))

# Sentadilla en la pared (de perfil)
pared = L((118,70),(118,455),w=14,o=.45)
def apoyo(hip_y, knee, foot=(262,450)):
    top = hip_y-125
    return floor+pared+head(160,top-55)+L((152,top),(150,hip_y))+L((150,hip_y),knee,foot,(foot[0]+36,450))+L((154,top+20),(164,top+90),(166,hip_y+10),w=22)
svg('sentadilla-pared-1', apoyo(290,(210,372)))
svg('sentadilla-pared-2', apoyo(315,(232,360)), arrow(330,230,330,320))

# Puentes (tumbada, de perfil)
esterilla = L((60,415),(452,415),w=8,o=.45)
brazo = L((160,398),(215,402),(265,402),w=20)
def puente(up, lift=False, band=False):
    hip = (268,320) if up else (268,385)
    knee = (345,285) if up else (335,290)
    out = esterilla+head(100,366)+L((145,388),hip)+brazo
    if lift:
        out += L(hip,knee,(352,398),(388,398),o=.4)+L(hip,(318,225),(395,240),(420,222))
    else:
        out += L(hip,knee,(352,398),(388,398))
    if band:
        x,y = ((hip[0]+3*knee[0])//4, (hip[1]+3*knee[1])//4)
        out += f'<ellipse cx="{x}" cy="{y}" rx="13" ry="29" transform="rotate(-35 {x} {y})" fill="#f2b441"/>'
    return out
svg('puente-1', puente(False))
svg('puente-2', puente(True), arrow(225,300,225,225))
svg('puente-banda-1', puente(False, band=True))
svg('puente-banda-2', puente(True, band=True), arrow(225,300,225,225))
svg('puente-marcha-1', puente(True))
svg('puente-marcha-2', puente(True, lift=True), arrow(450,300,450,215))

# Abrir rodillas con banda (de frente)
svg('abrir-rodillas-1', front(34, band=True))
svg('abrir-rodillas-2', front(100, band=True), arrow(110,385,60,385), arrow(402,385,452,385))
