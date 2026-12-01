import Constants from 'expo-constants';
import { AppleMaps, GoogleMaps } from 'expo-maps';
import { Platform } from 'react-native';
import type { Card, Point } from '@/domain/capsule';

export function CapsuleMap({ center, cards, open }: { center: Point; cards: Card[]; open: (id: string) => void }) {
  if (Platform.OS === 'android' && !Constants.expoConfig?.extra?.androidMapsEnabled) return null;
  const markers = cards.flatMap((card) => card.center ? [{ id: card.id, title: card.title, coordinates: card.center }] : []);
  const cameraPosition = { coordinates: center, zoom: 15 };
  const style = { height: 300, borderRadius: 14 };
  const select = (marker: { id?: string }) => { if (marker.id) open(marker.id); };
  return Platform.OS === 'ios'
    ? <AppleMaps.View style={style} markers={markers} cameraPosition={cameraPosition} onMarkerClick={select} />
    : <GoogleMaps.View style={style} markers={markers} cameraPosition={cameraPosition} onMarkerClick={select} />;
}
