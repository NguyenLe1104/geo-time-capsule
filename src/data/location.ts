import * as Location from 'expo-location';

export class LocationPermissionError extends Error {
  constructor() {
    super('Hãy cho phép vị trí chính xác trong cài đặt để mở hộp.');
  }
}

export async function currentLocation() {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (!permission.granted) throw new LocationPermissionError();
  if (!await Location.hasServicesEnabledAsync()) {
    throw new Error('Hãy bật dịch vụ vị trí trên điện thoại rồi thử lại.');
  }
  const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => {
    throw new Error('Chưa lấy được GPS. Hãy bật vị trí chính xác và thử lại ở ngoài trời.');
  });
  return {
    point: { latitude: location.coords.latitude, longitude: location.coords.longitude },
    accuracy_m: location.coords.accuracy,
    observed_at: new Date(location.timestamp).toISOString(),
  };
}
