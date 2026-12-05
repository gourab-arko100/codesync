const starters:Record<string,Record<string,string>>={
  Blank:{},
  Website:{
    'index.html':'<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><title>My website</title><link rel="stylesheet" href="style.css"></head>\n<body><main><h1>Hello, CodeSync</h1><button id="greet">Greet</button><p id="output"></p></main><script src="script.js"></script></body>\n</html>\n',
    'style.css':'body { font-family: system-ui, sans-serif; margin: 2rem; }\nbutton { padding: .5rem 1rem; }\n',
    'script.js':"document.getElementById('greet').addEventListener('click', () => {\n  document.getElementById('output').textContent = 'Welcome!';\n});\n",
  },
  JavaScript:{'src/main.js':"const greet = name => 'Hello, ' + name;\nconsole.log(greet('CodeSync'));\n"},
  TypeScript:{'src/main.ts':"function greet(name: string): string {\n  return 'Hello, ' + name;\n}\nconsole.log(greet('CodeSync'));\n"},
  Python:{'src/main.py':'def greet(name):\n    return f"Hello, {name}"\n\nprint(greet("CodeSync"))\n'},
  C:{'src/main.c':'#include <stdio.h>\n\nint main(void) {\n    puts("Hello, CodeSync");\n    return 0;\n}\n'},
  'C++':{'src/main.cpp':'#include <iostream>\n\nint main() {\n    std::cout << "Hello, CodeSync" << std::endl;\n}\n'},
  Java:{'src/Main.java':'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Hello, CodeSync");\n    }\n}\n'},
  PHP:{'src/index.php':'<?php\necho "Hello, CodeSync";\n'},
};
export function starterFiles(template:string,name:string) {
  return Object.entries({'README.md':'# '+name+'\n',...(starters[template]??{})});
}
