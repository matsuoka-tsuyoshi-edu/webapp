with open('js/stage.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i in range(635, 678):
    print(lines[i], end='')
