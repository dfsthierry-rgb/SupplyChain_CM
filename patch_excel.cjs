const fs = require('fs');

const path = 'src/utils/excel.ts';
let code = fs.readFileSync(path, 'utf8');

code = code.replace(
`export const styleRows = (worksheet: ExcelJS.Worksheet) => {
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      row.alignment = { vertical: 'middle' };
      
      // Alternate row colors (zebra striping)
      if (rowNumber % 2 === 0) {
        row.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF3F4F6' } // Tailwind gray-100
        };
      } else {
        row.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFFFFF' } // White
        };
      }
    }
    
    // Add thin borders to all cells
    row.eachCell({ includeEmpty: true }, cell => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  });
};`,
`export const styleRows = (worksheet: ExcelJS.Worksheet) => {
  worksheet.eachRow((row, rowNumber) => {
    if (rowNumber > 1) {
      row.alignment = { vertical: 'middle' };
      
      let isChildRow = false;
      row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
        if (colNumber === 1 && cell.value && cell.value.toString().includes('↳')) {
          isChildRow = true;
        }
      });
      
      if (!isChildRow) {
        row.font = { bold: true };
      }

      // Alternate row colors (zebra striping)
      if (rowNumber % 2 === 0) {
        row.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF3F4F6' } // Tailwind gray-100
        };
      } else {
        row.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFFFFFFF' } // White
        };
      }
    }
    
    // Add thin borders to all cells
    row.eachCell({ includeEmpty: true }, cell => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } }
      };
    });
  });
};`);

fs.writeFileSync(path, code);
