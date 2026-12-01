"""XML DTX legacy MDD (device:MDEUDeviceType) per Swissdamed dai dati EUDAMED (export area riservata o pubblico).

Uso: python3 -I json2xml_legacy.py OUTDIR PREFISSO SRN file1.json [file2.json ...]
 - ogni file: {"devices": [{"udi", "ref", "detail": <UDI-DI EUDAMED>, "basic": <EUDAMED DI / Basic EUDAMED>}]}
 - max 300 dispositivi per file (regola Swissdamed); i file si chiamano PREFISSO_01_<n>cod.xml, ...
Regole legacy (skill swissdamed-xml-legacy): niente productionIdentifier, baseQuantity, deviceMarking (UDI-1053);
EUDAMED DI B-... con issuing entity EUDAMED; certificati obbligatori per IIa/IIb/III (UDI-1096).
"""
import json, os, re, sys, uuid, datetime
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from json2xml import udi_xml, RISK, tail, b, esc

LCERT = {'ii-excluding-4': 'MDD_II_EX_4', 'ii-4': 'MDD_II_4', 'iii': 'MDD_III', 'iv': 'MDD_IV', 'v': 'MDD_V', 'vi': 'MDD_VI'}


def ident(tag, code):
    ent = 'EUDAMED' if code.startswith('B-') else 'GS1'
    return f'<{tag}><commondi:DICode>{esc(code)}</commondi:DICode><commondi:issuingEntityCode>{ent}</commondi:issuingEntityCode></{tag}>'


def mdeu_data(t, bcode):
    x = udi_xml(t, bcode)
    x = x.replace('<device:MDRUDIDIData>', '<device:MDEUData>').replace('</device:MDRUDIDIData>', '</device:MDEUData>')
    x = re.sub(r'<udidi:productionIdentifier>.*?</udidi:productionIdentifier>', '', x)
    x = re.sub(r'<udidi:baseQuantity>.*?</udidi:baseQuantity>', '', x)
    x = re.sub(r'<udidi:deviceMarking>.*?</udidi:deviceMarking>', '', x)
    # identificativo della Basic legacy: issuing entity EUDAMED
    x = re.sub(r'<udidi:basicUDIIdentifier>.*?</udidi:basicUDIIdentifier>', ident('udidi:basicUDIIdentifier', bcode), x)
    return x


def mdeu_di(bd, srn):
    x = [f"<basicudi:riskClass>{RISK[tail(bd['riskClass'])]}</basicudi:riskClass>"]
    if bd.get('deviceModel') and bd.get('deviceName'):
        x.append(f"<basicudi:modelName><commondi:model>{esc(bd['deviceModel'])}</commondi:model><commondi:name>{esc(bd['deviceName'])}</commondi:name></basicudi:modelName>")
    elif bd.get('deviceName'):
        x.append(f"<basicudi:modelName><commondi:name>{esc(bd['deviceName'])}</commondi:name></basicudi:modelName>")
    else:
        x.append(f"<basicudi:model>{esc(bd['deviceModel'])}</basicudi:model>")
    x += [ident('basicudi:identifier', bd['basicUdi']['code']),
          f"<basicudi:animalTissuesCells>{b(bd.get('animalTissues'))}</basicudi:animalTissuesCells>",
          f"<basicudi:humanTissuesCells>{b(bd.get('humanTissues'))}</basicudi:humanTissuesCells>",
          f"<basicudi:MFActorCode>{srn}</basicudi:MFActorCode>"]
    certs = bd.get('deviceCertificateInfoList') or []
    if certs:
        x.append('<basicudi:deviceCertificateLinks>' + ''.join(
            '<links:deviceCertificateLink>' + f"<links:certificateNumber>{esc(c['certificateNumber'])}</links:certificateNumber>"
            + (f"<links:expiryDate>{c['certificateExpiry'][:10]}</links:expiryDate>" if c.get('certificateExpiry') else '')
            + f"<links:NBActorCode>{c['notifiedBody']['srn']}</links:NBActorCode>"
            + (f"<links:certificateRevisionNumber>{esc(str(c['certificateRevision']))}</links:certificateRevisionNumber>" if c.get('certificateRevision') not in (None, '') else '')
            + f"<links:certificateType>{LCERT[tail(c['certificateType'])]}</links:certificateType></links:deviceCertificateLink>" for c in certs)
            + '</basicudi:deviceCertificateLinks>')
    typ = {'system': 'SYSTEM', 'procedure-pack': 'PROCEDURE_PACK'}.get(tail(bd.get('basicUdiType') or {}), 'DEVICE') if isinstance(bd.get('basicUdiType'), dict) else 'DEVICE'
    x += [f"<basicudi:humanProductCheck>{b(bd.get('humanProduct'))}</basicudi:humanProductCheck>",
          f"<basicudi:medicinalProductCheck>{b(bd.get('medicinalProduct'))}</basicudi:medicinalProductCheck>",
          f"<basicudi:type>{typ}</basicudi:type>",
          f"<commondi:active>{b(bd.get('active'))}</commondi:active>",
          f"<commondi:administeringMedicine>{b(bd.get('administeringMedicine'))}</commondi:administeringMedicine>",
          f"<commondi:implantable>{b(bd.get('implantable'))}</commondi:implantable>",
          f"<commondi:measuringFunction>{b(bd.get('measuringFunction'))}</commondi:measuringFunction>",
          f"<commondi:reusable>{b(bd.get('reusable'))}</commondi:reusable>",
          "<eudi:applicableLegislation>MDD</eudi:applicableLegislation>"]
    return '<device:MDEUDI>' + ''.join(x) + '</device:MDEUDI>'


HEAD = '''<?xml version="1.0" encoding="UTF-8"?>
<m:Push version="3.0.30"
  xmlns:m="https://ec.europa.eu/tools/eudamed/dtx/servicemodel/Message/v1"
  xmlns:s="https://ec.europa.eu/tools/eudamed/dtx/servicemodel/Service/v1"
  xmlns:device="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/Device/v1"
  xmlns:basicudi="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/Device/BasicUDI/v1"
  xmlns:udidi="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/UDIDI/v1"
  xmlns:commondi="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/Device/CommonDevice/v1"
  xmlns:eudi="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/Device/LegacyDevice/EUDI/v1"
  xmlns:links="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/Links/v1"
  xmlns:lsn="https://ec.europa.eu/tools/eudamed/dtx/datamodel/Entity/Common/LanguageSpecific/v1"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <m:conversationID>{c}</m:conversationID>
  <m:correlationID>{r}</m:correlationID>
  <m:creationDateTime>{t}</m:creationDateTime>
  <m:messageID>{m}</m:messageID>
  <m:recipient>
    <m:node><s:nodeActorCode>EUDAMED</s:nodeActorCode><s:nodeID>eDelivery:EUDAMED</s:nodeID></m:node>
    <m:service><s:serviceID>DEVICE</s:serviceID><s:serviceOperation>POST</s:serviceOperation></m:service>
  </m:recipient>
  <m:payload>
'''
TAIL = '''  </m:payload>
  <m:sender>
    <m:node><s:nodeActorCode>{srn}</s:nodeActorCode></m:node>
    <m:service><s:serviceID>DEVICE</s:serviceID><s:serviceOperation>POST</s:serviceOperation></m:service>
  </m:sender>
</m:Push>
'''

if __name__ == '__main__':
    out, pref, srn, files = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4:]
    os.makedirs(out, exist_ok=True)
    devs = {}
    for f in files:
        for x in json.load(open(f))['devices']:
            devs[x['detail']['primaryDi']['code']] = x
    devs = sorted(devs.values(), key=lambda x: x['detail']['reference'])
    for k in range(0, len(devs), 300):
        part = devs[k:k + 300]
        body = ''.join(f'    <device:Device xsi:type="device:MDEUDeviceType">{mdeu_data(x["detail"], x["basic"]["basicUdi"]["code"])}{mdeu_di(x["basic"], srn)}</device:Device>\n' for x in part)
        now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%S.%fZ')
        fn = os.path.join(out, f'{pref}_{k // 300 + 1:02d}_{len(part)}cod.xml')
        open(fn, 'w', encoding='utf-8').write(HEAD.format(c=uuid.uuid4(), r=uuid.uuid4(), t=now, m=uuid.uuid4()) + body + TAIL.format(srn=srn))
        print(fn, len(part))
