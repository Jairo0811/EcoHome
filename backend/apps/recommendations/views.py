from rest_framework import viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.response import Response
from apps.homes.permissions import accessible_homes
from .models import Recommendation
from .serializers import RecommendationSerializer
from .services import generate_for_home

class RecommendationViewSet(viewsets.ReadOnlyModelViewSet):
 serializer_class=RecommendationSerializer
 def get_queryset(self):
  queryset=Recommendation.objects.filter(home__in=accessible_homes(self.request.user),status=Recommendation.Status.ACTIVE)
  home_id=self.request.query_params.get('home')
  return queryset.filter(home_id=home_id) if home_id and home_id.isdigit() else queryset
 @action(detail=False,methods=['post'])
 def refresh(self,request):
  generated=[]
  # Regenerar es una operación de escritura: los roles de solo lectura no la ejecutan.
  for home in accessible_homes(request.user):
   if home.user_can_operate(request.user): generated.extend(r for r in generate_for_home(home) if r.status==Recommendation.Status.ACTIVE)
  return Response(self.get_serializer(generated,many=True).data)
 @action(detail=True,methods=['post'])
 def dismiss(self,request,pk=None):
  rec=self.get_object()
  if not rec.home.user_can_manage(request.user): raise PermissionDenied('No tienes permisos para descartar recomendaciones.')
  rec.status=Recommendation.Status.DISMISSED;rec.save(update_fields=['status','generated_at']);return Response(self.get_serializer(rec).data)
 @action(detail=True,methods=['post'])
 def apply(self,request,pk=None):
  rec=self.get_object()
  if not rec.home.user_can_manage(request.user): raise PermissionDenied('No tienes permisos para marcar recomendaciones como aplicadas.')
  rec.status=Recommendation.Status.APPLIED;rec.save(update_fields=['status','generated_at']);return Response(self.get_serializer(rec).data)
