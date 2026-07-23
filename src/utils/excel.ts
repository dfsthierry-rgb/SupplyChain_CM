import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export const styleHeader = (worksheet: ExcelJS.Worksheet) => {
  const headerRow = worksheet.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF2563EB' } // Tailwind blue-600
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' };
  
  // Add auto filter
  worksheet.autoFilter = {
    from: { row: 1, column: 1 },
    to: { row: 1, column: worksheet.columns.length }
  };
};

export const autoFitColumns = (worksheet: ExcelJS.Worksheet, extraWidth: number = 2) => {
  worksheet.columns.forEach(column => {
    let maxLength = 0;
    column.eachCell!({ includeEmpty: true }, cell => {
      const columnLength = cell.value ? cell.value.toString().length : 10;
      if (columnLength > maxLength) {
        maxLength = columnLength;
      }
    });
    column.width = maxLength + extraWidth;
  });
};

export const styleRows = (worksheet: ExcelJS.Worksheet) => {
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
};

export const addDataToSheet = (worksheet: ExcelJS.Worksheet, data: any[]) => {
  if (data.length === 0) return;
  
  // Get headers from the first object
  const headers = Object.keys(data[0]);
  
  worksheet.columns = headers.map(header => ({
    header,
    key: header,
  }));
  
  worksheet.addRows(data);
  
  styleHeader(worksheet);
  styleRows(worksheet);
  autoFitColumns(worksheet);
};

export const saveWorkbook = async (workbook: ExcelJS.Workbook, filename: string) => {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  saveAs(blob, filename);
};
