with open('js/stage.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i in range(2040, 2095):
    print(lines[i], end='')
