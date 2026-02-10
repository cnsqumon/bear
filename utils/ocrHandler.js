const fs = require('fs');
const tencentcloud = require('tencentcloud-sdk-nodejs-ocr');
const OcrClient = tencentcloud.ocr.v20181119.Client;

function createClient(secretId, secretKey) {
  return new OcrClient({
    credential: { secretId, secretKey },
    region: 'ap-guangzhou',
    profile: {
      httpProfile: { endpoint: 'ocr.tencentcloudapi.com' },
    },
  });
}

function extractInvoiceContent(response) {
  const items = response.Items || [];
  if (items.length > 0) {
    const names = items.map((item) => item.Name).filter(Boolean)
      .map((name) => name.replace(/^\*[^*]*\*/g, ''));
    if (names.length > 0) {
      return names.join('、');
    }
  }

  const infos = response.VatInvoiceInfos || [];
  const serviceEntry = infos.find(
    (info) => info.Name === '货物或应税劳务、服务名称'
  );
  if (serviceEntry && serviceEntry.Value) {
    return serviceEntry.Value.replace(/^\*[^*]*\*/g, '');
  }

  return null;
}

function parseAmount(amountStr) {
  if (!amountStr || typeof amountStr !== 'string') {
    return null;
  }
  const cleaned = amountStr.replace(/[¥￥,，\s]/g, '');
  const num = parseFloat(cleaned);
  if (isNaN(num) || !isFinite(num)) {
    return null;
  }
  return num;
}

function extractInvoiceAmount(response) {
  const infos = response.VatInvoiceInfos || [];

  const totalEntry = infos.find((info) => info.Name === '价税合计(小写)');
  if (totalEntry && totalEntry.Value) {
    const amount = parseAmount(totalEntry.Value);
    if (amount !== null) {
      return amount;
    }
  }

  return null;
}

async function recognize(filePath, secretId, secretKey) {
  let fileBuffer;
  try {
    fileBuffer = fs.readFileSync(filePath);
  } catch (err) {
    throw new Error(`文件读取失败: ${filePath}`);
  }

  const base64Data = fileBuffer.toString('base64');
  const client = createClient(secretId, secretKey);

  let response;
  try {
    response = await client.VatInvoiceOCR({
      ImageBase64: base64Data,
      IsPdf: true,
      PdfPageNumber: 1,
    });
  } catch (err) {
    if (err.code && err.code.includes('AuthFailure')) {
      throw err;
    }
    if (err.code === 'FailedOperation.ImageDecodeFailed' ||
        err.code === 'FailedOperation.UnKnowError' ||
        err.code === 'FailedOperation.OcrFailed') {
      return { invoiceContent: null, invoiceAmount: null };
    }
    throw err;
  }

  const invoiceContent = extractInvoiceContent(response);
  const invoiceAmount = extractInvoiceAmount(response);

  return { invoiceContent, invoiceAmount };
}

module.exports = { recognize, parseAmount };
