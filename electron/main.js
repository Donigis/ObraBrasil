const { app, BrowserWindow, Menu, dialog, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 380,
    minHeight: 600,
    title: 'ObraMaster PRO — Motor FlexViga',
    backgroundColor: '#f4f5f7',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  const distIndex = path.join(__dirname, '../dist/index.html');
  const rootIndex = path.join(__dirname, '../index.html');

  if (fs.existsSync(distIndex)) {
    mainWindow.loadFile(distIndex);
  } else {
    mainWindow.loadFile(rootIndex);
  }

  buildMenu();
}

async function exportarPdfNativo() {
  if (!mainWindow) return { ok: false };

  const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
    title: 'Salvar Relatório da Obra em PDF',
    defaultPath: `ObraMaster-Relatorio-${new Date().toISOString().slice(0, 10)}.pdf`,
    filters: [{ name: 'Documento PDF', extensions: ['pdf'] }]
  });

  if (canceled || !filePath) return { ok: false, canceled: true };

  const pdfBuffer = await mainWindow.webContents.printToPDF({
    pageSize: 'A4',
    printBackground: true,
    margins: {
      top: 0.4,
      bottom: 0.4,
      left: 0.4,
      right: 0.4
    }
  });

  fs.writeFileSync(filePath, pdfBuffer);
  return { ok: true, filePath };
}

function buildMenu() {
  const template = [
    {
      label: 'Arquivo',
      submenu: [
        {
          label: 'Imprimir Tela / Relatório',
          accelerator: 'CmdOrCtrl+P',
          click: () => mainWindow && mainWindow.webContents.print({ silent: false, printBackground: true })
        },
        {
          label: 'Salvar Página Atual em PDF...',
          accelerator: 'CmdOrCtrl+Shift+P',
          click: async () => {
            try {
              const res = await exportarPdfNativo();
              if (res.ok) {
                dialog.showMessageBox(mainWindow, {
                  type: 'info',
                  title: 'PDF Salvo',
                  message: `Arquivo salvo com sucesso em:\n${res.filePath}`
                });
              }
            } catch (err) {
              dialog.showErrorBox('Erro ao gerar PDF', String(err.message || err));
            }
          }
        },
        { type: 'separator' },
        { role: 'reload', label: 'Recarregar' },
        { role: 'quit', label: 'Sair' }
      ]
    },
    {
      label: 'Visualizar',
      submenu: [
        { role: 'zoomIn', label: 'Aumentar Zoom' },
        { role: 'zoomOut', label: 'Diminuir Zoom' },
        { role: 'resetZoom', label: 'Zoom Padrão (100%)' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Tela Cheia' },
        { role: 'toggleDevTools', label: 'Ferramentas do Desenvolvedor' }
      ]
    },
    {
      label: 'Ajuda',
      submenu: [
        {
          label: 'Sobre o ObraMaster PRO',
          click: () => {
            dialog.showMessageBox(mainWindow, {
              type: 'info',
              title: 'Sobre o ObraMaster PRO',
              message: 'ObraMaster PRO (Motor FlexViga) v' + app.getVersion(),
              detail:
                'Aplicativo 100% offline para pré-dimensionamento estrutural (NBR 6118 / NBR 6120), concretos e orçamento de obras.\n\nAviso Legal: Não substitui projeto estrutural nem a ART/RRT de engenheiro civil ou arquiteto habilitado.'
            });
          }
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

ipcMain.handle('export-pdf', async () => exportarPdfNativo());

app.whenReady().then(() => {
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});