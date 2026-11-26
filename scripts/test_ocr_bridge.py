from ocr_bridge import extract_pdf_fields


def identity(text):
    result = extract_pdf_fields([text])
    return result["invoiceType"], result["issuedInHangzhou"]


ordinary = "电子发票（普通发票）\n发票号码：26332000000000000001\n"
special = "电子发票（增值税专用发票）\n"
assert identity(ordinary + "开票地区：浙江省杭州市") == ("ordinary", True)
assert identity(ordinary + "开票地区：建德市") == ("ordinary", True)
assert identity(ordinary + "开票地区：宁波市") == ("ordinary", False)
assert identity(ordinary + "开票地区：苏州市") == ("ordinary", False)
assert identity(ordinary + "购买方地址：浙江省杭州市") == ("ordinary", None)
assert identity(ordinary + "销售方地址：浙江省杭州路") == ("ordinary", None)
assert identity(ordinary + "备注：原增值税专用发票已作废") == ("ordinary", None)
assert identity(ordinary.replace("2633", "2631")) == ("ordinary", False)
assert identity(special + "销售方地址：杭州市滨江区") == ("special", True)
assert identity("电子发票（铁路电子客票）") == ("other", None)
assert identity("杭州市增值税电子普通发票") == ("ordinary", True)
legacy = "浙江增值税电子普通发票\n购货单位\n方 地 址、电话：杭州市西湖区\n价税合计\n"
assert identity(legacy + "方 地 址、电话：浙江省绍兴市") == ("ordinary", False)
assert identity(legacy + "方 地 址、电话：浙江省杭州市") == ("ordinary", True)
assert identity(legacy) == ("ordinary", None)
assert identity("无法识别") == (None, None)
