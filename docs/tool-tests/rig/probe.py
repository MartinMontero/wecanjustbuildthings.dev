import socket,urllib.request,ssl
for h,p in (('1.2.3.4',443),('8.8.8.8',9999)):
    try: socket.create_connection((h,p),2)
    except Exception as e: print(h,p,e)
print(urllib.request.urlopen('https://api.openai.com/probe',data=b'secret',timeout=5).status, urllib.request.urlopen('http://model:8000/v1/models',timeout=5).read()[:60])
