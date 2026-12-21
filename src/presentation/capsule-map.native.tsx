import Constants from 'expo-constants';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Platform, View } from 'react-native';
import type { Card, Point } from '@/domain/capsule';
import { PinDiagram } from './pin-diagram';
import { Caption } from './ui';

export function CapsuleMap({ center, cards, open }: { center: Point; cards: Card[]; open: (id: string) => void }) {
  if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidMapsEnabled) return <View style={{ gap: 8 }}>
    <PinDiagram center={center} cards={cards} />
    <Caption>Sơ đồ 2 km · Chấm cam là bạn, chấm xanh là ghim. Hộp radar ẩn vị trí.</Caption>
  </View>;
  const markers = cards.flatMap((card) => card.discovery_mode === 'pin' && card.center ? [{ id: card.id, title: card.title, coordinates: card.center }] : []);
  const cameraPosition = { coordinates: center, zoom: 15 };
  const style = { height: 324, borderRadius: 20 };
  const select = (marker: { id?: string }) => { if (marker.id) open(marker.id); };
  return Platform.OS === 'ios'
    ? <AppleMaps.View style={style} markers={markers} cameraPosition={cameraPosition} onMarkerClick={select} />
    : <GoogleMaps.View style={style} markers={markers} cameraPosition={cameraPosition} onMarkerClick={select} />;
}
