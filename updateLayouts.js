const fs = require('fs');
const path = require('path');

const pagesDir = path.join(__dirname, 'src/pages');
const files = fs.readdirSync(pagesDir).filter(f => f.endsWith('.tsx') && f !== 'ClientQuoteReviewPage.tsx');

for (const file of files) {
  const filePath = path.join(pagesDir, file);
  let content = fs.readFileSync(filePath, 'utf8');
  
  if (!content.includes('PageLayout')) {
    const lines = content.split('\n');
    let replaced = false;
    let importAdded = false;
    
    // add import at top
    const lastImportIndex = lines.findLastIndex(line => line.startsWith('import '));
    if (lastImportIndex !== -1) {
        lines.splice(lastImportIndex + 1, 0, "import { PageLayout } from '../components/Shared/Layout/PageLayout';");
        importAdded = true;
    }
    
    // basic match strategy
    for (let i = 0; i < lines.length; i++) {
       if (lines[i].includes('return (') && !replaced) {
          // Find next div that's a container
          for (let j = i + 1; j < Math.min(i + 5, lines.length); j++) {
              if (lines[j].includes('<div className="space-y-6') || lines[j].includes('<div className="h-full flex flex-col bg-white relative"')) {
                 if (lines[j].includes('<div className="space-y-6"')) {
                    lines[j] = lines[j].replace('<div className="space-y-6"', '<PageLayout');
                 } else if (lines[j].includes('<div className="space-y-6 pb-20"')) {
                    lines[j] = lines[j].replace('<div className="space-y-6 pb-20"', '<PageLayout');
                 } else if (lines[j].includes('<div className="space-y-6 pb-20 md:pb-0"')) {
                    lines[j] = lines[j].replace('<div className="space-y-6 pb-20 md:pb-0"', '<PageLayout');
                 } else if (lines[j].includes('<div className="space-y-6 pb-20 relative"')) {
                    lines[j] = lines[j].replace('<div className="space-y-6 pb-20 relative"', '<PageLayout className="relative"');
                 } else if (lines[j].includes('<div className="space-y-6 animate-fade-in pb-20"')) {
                    lines[j] = lines[j].replace('<div className="space-y-6 animate-fade-in pb-20"', '<PageLayout');
                 } else if (lines[j].includes('<div className="h-full flex flex-col bg-white relative"')) {
                    lines[j] = lines[j].replace('<div className="h-full flex flex-col bg-white relative"', '<PageLayout className="h-full flex flex-col bg-white relative"');
                 }

                 // Now we need to find the matching closing div for this root
                 let depth = 1;
                 for (let k = j + 1; k < lines.length; k++) {
                     if (lines[k].includes('<div')) {
                        const count = (lines[k].match(/<div/g) || []).length;
                        depth += count;
                     }
                     if (lines[k].includes('</div')) {
                        const count = (lines[k].match(/<\/div/g) || []).length;
                        depth -= count;
                        if (depth === 0) {
                           // This is the closing tag
                           lines[k] = lines[k].replace('</div>', '</PageLayout>');
                           replaced = true;
                           break;
                        }
                     }
                 }
                 break;
              }
          }
       }
       if (replaced) break;
    }
    
    if (replaced && importAdded) {
       fs.writeFileSync(filePath, lines.join('\n'));
       console.log('Updated', file);
    }
  }
}
