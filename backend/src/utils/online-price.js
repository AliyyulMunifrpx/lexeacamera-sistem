export const getFinalOnlinePrice = ({
  price,
  online_price,
  online_percentage,
}) => {
  if (online_price === null || online_price === undefined) return null;
  return online_price + Math.round((price * (online_percentage ?? 0)) / 100);
};
