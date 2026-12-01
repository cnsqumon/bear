from ocr_bridge import extract_pdf_fields


def identity(text):
    result = extract_pdf_fields([text])
    return result["invoiceType"], result["issuedInHangzhou"]


ordinary = "电子发票（普通发票）\n发票号码：26332000000000000001\n"
special = "电子发票（增值税专用发票）\n"
assert identity(ordinary + "销售方名称：杭州某餐饮有限公司") == ("ordinary", True)
assert identity(ordinary.replace("2633", "2631") + "销售方名称：某餐饮有限公司（杭州分公司）") == ("ordinary", True)
assert identity(ordinary + "销售方名称：浙江某餐饮有限公司 销售方地址：杭州市西湖区") == ("ordinary", None)
assert identity(ordinary + "购 名 称：杭州某科技公司 销 名 称：宁波某餐饮公司") == ("ordinary", None)
assert identity(ordinary + "名称：宁波某科技公司 名称：杭州某餐饮公司") == ("ordinary", True)
assert identity(ordinary + "购买方名称：杭州某科技公司\n销售方地址：杭州市滨江区\n开票地区：杭州市") == ("ordinary", None)
assert identity(ordinary + "备注：销售方名称：杭州某餐饮公司") == ("ordinary", None)
assert identity(ordinary + "名称：杭州买方 名称：宁波卖方\n项目名称\n价税合计\n备注：\n销售方名称：杭州其他公司") == ("ordinary", None)
assert identity(ordinary + "销售方名称：\n销售方地址：杭州市滨江区") == ("ordinary", None)
assert identity(special + "销售方信息\n名 称：杭州某餐饮公司") == ("special", True)
assert identity("电子发票（铁路电子客票）") == ("other", None)
legacy = "杭州市增值税电子普通发票\n购货单位\n名称：某科技公司\n价税合计\n"
assert identity(legacy + "销货单位\n名 称：某餐饮公司") == ("ordinary", None)
assert identity(legacy + "销货单位\n名 称：杭州某餐饮公司") == ("ordinary", True)
assert identity(legacy) == ("ordinary", None)
assert identity("无法识别") == (None, None)

for item in ("餐饮费", "餐饮餐费", "餐饮服务"):
    fields = extract_pdf_fields([ordinary + f"项目名称\n*生产生活服务*{item} 次 1 10.00\n*食品*饮品 项 1 2.00\n合计"])
    assert fields["invoiceContent"] == f"{item}、饮品"
    assert fields["invoiceCategory"] == "生产生活服务、食品"
