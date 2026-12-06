/**
 * Dynamic Template Parser Engine
 * Compiles HTML templates with embedded Liquid/Handlebars style variables, conditionals, and loops.
 */

export function renderTemplate(htmlTemplate, data) {
  if (!htmlTemplate) return '';
  let rendered = htmlTemplate;

  // 1. Process Loops: {% for item in items %} ... {% endfor %}
  const loopRegex = /\{%\s*for\s+(\w+)\s+in\s+([\w_.]+)\s*%\}([\s\S]*?)\{%\s*endfor\s*%\}/g;
  rendered = rendered.replace(loopRegex, (match, itemName, listName, innerHtml) => {
    // Resolve nested list path (e.g. details.items or items)
    const list = listName.split('.').reduce((acc, part) => acc && acc[part], data) || [];
    if (!Array.isArray(list)) return '';

    const isTruthy = (v) => !(!v || (Array.isArray(v) && v.length === 0));
    const itemIfRegex = new RegExp(`\\{%\\s*if\\s+${itemName}\\.([\\w_]+)\\s*%\\}([\\s\\S]*?)\\{%\\s*endif\\s*%\\}`, 'g');

    return list.map((item, index) => {
      let itemHtml = innerHtml;
      // Conditionals on the current item (e.g. {% if item.description %}) are resolved per item
      itemHtml = itemHtml.replace(itemIfRegex, (m, key, inner) => (isTruthy(item[key]) ? inner : ''));
      // Replace item variables (e.g., {{ item.name }} or {{ item.price }})
      const itemVarRegex = new RegExp(`\\{\\{\\s*${itemName}\\.([\\w_]+)\\s*\\}\\}`, 'g');
      itemHtml = itemHtml.replace(itemVarRegex, (m, key) => {
        if (key === 'index_1') return String(index + 1);
        if (key === 'index') return String(index);
        return item[key] !== undefined ? String(item[key]) : '';
      });
      return itemHtml;
    }).join('');
  });

  // 2. Process Conditionals: {% if var %} ... {% endif %}
  const ifRegex = /\{%\s*if\s+([\w_.]+)\s*%\}([\s\S]*?)\{%\s*endif\s*%\}/g;
  rendered = rendered.replace(ifRegex, (match, varName, innerHtml) => {
    const val = varName.split('.').reduce((acc, part) => acc && acc[part], data);
    // Treat empty array, false, null, undefined, or empty string as falsy
    const isFalsy = !val || (Array.isArray(val) && val.length === 0);
    return !isFalsy ? innerHtml : '';
  });

  // 3. Process Simple Placeholders: {{ var }}
  const varRegex = /\{\{\s*([\w_.]+)\s*\}\}/g;
  rendered = rendered.replace(varRegex, (match, path) => {
    const value = path.split('.').reduce((acc, part) => acc && acc[part], data);
    return value !== undefined && value !== null ? String(value) : '';
  });

  return rendered;
}
