import * as Location from 'expo-location';

export async function currentLocation() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new Error('Hãy cấp quyền vị trí để tiếp tục.');
  const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return {
    point: { latitude: location.coords.latitude, longitude: location.coords.longitude },
    accuracy_m: location.coords.accuracy,
    observed_at: new Date(location.timestamp).toISOString(),
  };
}
