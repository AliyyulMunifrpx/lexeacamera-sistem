export const getFinalOnlinePrice = ({ price, online_percentage }) => {
  if (online_percentage === null || online_percentage === undefined)
    return null;
  return price + Math.round((price * online_percentage) / 100);
};
