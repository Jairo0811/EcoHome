from rest_framework import status
from rest_framework.decorators import api_view
from rest_framework.response import Response
from apps.homes.views import accessible_homes
from .services import ensure_demo_devices, simulate

@api_view(['POST'])
def run(request):
 homes=accessible_homes(request.user);home_id=request.data.get('home')
 # Sin 'home' explícito se usa el primer hogar que el usuario puede administrar.
 home=homes.filter(id=home_id).first() if home_id else next((h for h in homes.order_by('id') if h.user_can_manage(request.user)),homes.first())
 if not home: return Response({'detail':'No hay un hogar accesible para simular.'},status=status.HTTP_404_NOT_FOUND)
 if not home.user_can_manage(request.user): return Response({'detail':'No tienes permisos para simular este hogar.'},status=status.HTTP_403_FORBIDDEN)
 try: steps=int(request.data.get('steps',1));seed=request.data.get('seed');seed=int(seed) if seed is not None else None
 except (TypeError,ValueError): return Response({'detail':'steps y seed deben ser enteros.'},status=status.HTTP_400_BAD_REQUEST)
 demo=ensure_demo_devices(home) if request.data.get('createDemoDevices') is True else []
 ids=simulate(home,steps,seed);return Response({'home':home.id,'steps':max(1,min(steps,100)),'telemetryCreated':len(ids),'telemetryIds':ids,'demoDevicesCreated':len(demo)},status=status.HTTP_201_CREATED)
