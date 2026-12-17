with open('js/stage.js', 'r', encoding='utf-8') as f:
    lines = f.readlines()

for i in range(1100, 1175):
    safe = lines[i].rstrip().encode('ascii', errors='replace').decode('ascii')
    print(f"{i+1}: {safe}")
